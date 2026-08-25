use std::sync::Arc;

use tokio::sync::{Mutex, Semaphore};

use crate::store::Stores;

const PASSWORD_TASK_LIMIT: usize = 2;

#[derive(Debug, Clone)]
pub struct AppState {
    pub stores: Stores,
    pub secure_cookies: bool,
    pub bootstrap_lock: Arc<Mutex<()>>,
    pub(crate) password_limiter: Arc<Semaphore>,
}

impl AppState {
    pub fn new(stores: Stores, secure_cookies: bool) -> Self {
        Self {
            stores,
            secure_cookies,
            bootstrap_lock: Arc::new(Mutex::new(())),
            password_limiter: Arc::new(Semaphore::new(PASSWORD_TASK_LIMIT)),
        }
    }
}
