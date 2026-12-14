"""Create this host's private demo settings once, from the project root."""
import os
import argparse
import secrets
import socket
from pathlib import Path

def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog-network", required=True, help="Existing Docker network with the catalog database")
    parser.add_argument("--web-image", required=True, help="Built DBT-UI web image")
    args = parser.parse_args()
    ports = set()
    while len(ports) < 2:
        ports.add(free_port())
    oidc_port, web_port = ports
    settings = {
        "KC_WEB_IMAGE": args.web_image,
        "KC_CATALOG_NETWORK": args.catalog_network,
        "KC_WEB_PORT": web_port,
        "KC_DEMO_PORT": oidc_port,
        "KC_DEMO_HOST": f"auth-{secrets.token_hex(8)}.localhost",
        "KC_DEMO_REALM": "catalog-" + secrets.token_hex(6),
        "KC_DEMO_READER": "u-" + secrets.token_hex(8),
        "KC_DEMO_EDITOR": "u-" + secrets.token_hex(8),
        "KC_DIRECTORY_ID": "svc-" + secrets.token_hex(8),
    }
    for key in ("KC_DIRECTORY_SECRET", "KC_DB_SECRET", "KC_LOGIN_SECRET", "KC_READER_PASSWORD", "KC_EDITOR_PASSWORD"):
        settings[key] = secrets.token_urlsafe(36)
    path = Path(".env.keycloak-demo")
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        for key, value in settings.items():
            file.write(f"{key}={value}\n")
    print("Created private demo configuration with mode 0600.")

if __name__ == "__main__":
    main()
