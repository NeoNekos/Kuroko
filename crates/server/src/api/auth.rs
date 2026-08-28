use std::{str::FromStr, sync::Arc, time::SystemTime};

use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use password_hash::{SaltString, rand_core::OsRng};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::Semaphore;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Root,
    Admin,
    User,
}

impl FromStr for Role {
    type Err = ();

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value {
            "root" => Ok(Self::Root),
            "admin" => Ok(Self::Admin),
            "user" => Ok(Self::User),
            _ => Err(()),
        }
    }
}

impl Role {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Root => "root",
            Self::Admin => "admin",
            Self::User => "user",
        }
    }

    pub fn can_manage_groups(self) -> bool {
        self == Self::Root
    }

    pub fn can_read_all_groups(self) -> bool {
        matches!(self, Self::Root | Self::Admin)
    }

    pub fn can_manage_users(self) -> bool {
        self == Self::Root
    }

    /// Runtime configuration is an operator concern, so Admin holds it in full.
    pub fn can_manage_models(self) -> bool {
        matches!(self, Self::Root | Self::Admin)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Actor {
    pub id: i64,
    pub username: String,
    pub role: Role,
}

#[derive(Debug, thiserror::Error)]
pub enum CryptoError {
    #[error("secure random generation failed: {0}")]
    Random(String),
    #[error("password service is busy")]
    Busy,
    #[error("password hashing failed")]
    PasswordHash,
    #[error("password worker failed")]
    Worker,
}

pub const ACCESS_SECRET_PREFIX: &str = "sk_";

pub fn new_token() -> Result<(String, [u8; 32]), CryptoError> {
    let token = random_secret()?;
    let digest = token_digest(&token);
    Ok((token, digest))
}

/// Client credentials share the session token derivation, distinguished only by
/// a prefix so a leaked string is recognizable as a Kuroko access key.
pub fn new_access_secret() -> Result<String, CryptoError> {
    Ok(format!("{ACCESS_SECRET_PREFIX}{}", random_secret()?))
}

fn random_secret() -> Result<String, CryptoError> {
    let mut bytes = [0_u8; 32];
    getrandom::fill(&mut bytes).map_err(|error| CryptoError::Random(error.to_string()))?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub fn token_digest(token: &str) -> [u8; 32] {
    Sha256::digest(token.as_bytes()).into()
}

pub async fn hash_password(
    password: String,
    limiter: &Arc<Semaphore>,
) -> Result<String, CryptoError> {
    let permit = limiter
        .clone()
        .try_acquire_owned()
        .map_err(|_| CryptoError::Busy)?;
    tokio::task::spawn_blocking(move || {
        let result = {
            let salt = SaltString::generate(&mut OsRng);
            Argon2::default()
                .hash_password(password.as_bytes(), &salt)
                .map(|hash| hash.to_string())
                .map_err(|_| CryptoError::PasswordHash)
        };
        drop(permit);
        result
    })
    .await
    .map_err(|_| CryptoError::Worker)?
}

pub async fn verify_password(
    password: String,
    hash: String,
    limiter: &Arc<Semaphore>,
) -> Result<bool, CryptoError> {
    let permit = limiter
        .clone()
        .try_acquire_owned()
        .map_err(|_| CryptoError::Busy)?;
    tokio::task::spawn_blocking(move || {
        let result = (|| {
            let hash = PasswordHash::new(&hash).map_err(|_| CryptoError::PasswordHash)?;
            Ok(Argon2::default()
                .verify_password(password.as_bytes(), &hash)
                .is_ok())
        })();
        drop(permit);
        result
    })
    .await
    .map_err(|_| CryptoError::Worker)?
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(i64::MAX as u128) as i64
}

#[cfg(test)]
mod tests {
    use std::{sync::Arc, time::Duration};

    use tokio::sync::Semaphore;

    use super::{CryptoError, Role, hash_password, new_token, token_digest, verify_password};

    #[test]
    fn role_management_matrix_matches_the_fixed_product_roles() {
        assert!(Role::Root.can_manage_groups());
        assert!(!Role::Admin.can_manage_groups());
        assert!(!Role::User.can_manage_groups());
        assert!(Role::Root.can_read_all_groups());
        assert!(Role::Admin.can_read_all_groups());
        assert!(!Role::User.can_read_all_groups());
        assert!(Role::Root.can_manage_users());
        assert!(!Role::Admin.can_manage_users());
        assert!(!Role::User.can_manage_users());
        assert!(Role::Root.can_manage_models());
        assert!(Role::Admin.can_manage_models());
        assert!(!Role::User.can_manage_models());
    }

    #[test]
    fn random_tokens_store_only_a_matching_digest() {
        let (first, first_digest) = new_token().unwrap();
        let (second, second_digest) = new_token().unwrap();
        assert_eq!(first_digest, token_digest(&first));
        assert_eq!(second_digest, token_digest(&second));
        assert_ne!(first, second);
        assert_ne!(first_digest, second_digest);
    }

    #[tokio::test]
    async fn password_hashing_is_immediately_busy_without_a_permit() {
        let limiter = Arc::new(Semaphore::new(0));

        let result = tokio::time::timeout(
            Duration::from_millis(100),
            hash_password("correct horse battery staple".to_owned(), &limiter),
        )
        .await
        .expect("a saturated password limiter must not queue");

        assert!(matches!(result, Err(CryptoError::Busy)));
    }

    #[tokio::test]
    async fn password_verification_is_immediately_busy_without_a_permit() {
        let limiter = Arc::new(Semaphore::new(0));

        let result = tokio::time::timeout(
            Duration::from_millis(100),
            verify_password(
                "correct horse battery staple".to_owned(),
                "not-a-password-hash".to_owned(),
                &limiter,
            ),
        )
        .await
        .expect("a saturated password limiter must not queue");

        assert!(matches!(result, Err(CryptoError::Busy)));
    }
}
