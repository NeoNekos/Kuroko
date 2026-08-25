use std::{env, path::PathBuf};

fn main() {
    let manifest_dir =
        PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR is set"));
    let dist = manifest_dir.join("../webui/dist");
    let index = dist.join("index.html");

    println!("cargo:rerun-if-changed={}", dist.display());
    println!("cargo:rerun-if-changed=migrations/control");
    println!("cargo:rerun-if-changed=migrations/events");

    if !index.is_file() {
        panic!(
            "WebUI build output is missing: {}. Run `pnpm --dir crates/webui build` before building the server.",
            index.display()
        );
    }
}
