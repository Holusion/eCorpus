---
title: Quick Installation
rank: 0
---


## Quick Installation

Creating a test instance of eCorpus using docker can be done by running this command: 

```bash
docker compose -f oci://ghcr.io/holusion/e-corpus:app up
```

if oci artifacts are not supported on your system, use the base [docker-compose.yml](#base-compose-file) example provided below.


Open a browser and navigate to [localhost:8000](http://localhost:8000){:target="_blank"} to access the eCorpus instance.

### Creating the first user account

When the application is launched, it is in "open mode", which allows you to create a first user account via the command line. To create an account, open another terminal and run the following command:

```bash
curl -XPOST -H "Content-Type: application/json" \
-d '{
  "username":"<...>", 
  "password":"<...>",
  "email":"<...>",
  "level": "admin"
}' "http://localhost:8000/users"
```

 > Replace `<...>` with your desired username, password, and email address.

This request is only accepted while the instance has no user. The password must be at least 8 characters long.

Other accounts can then be created via the web interface, on the "**users**" page of the [administration](/en/doc/advancedUses/userAdministration).

### Going further

After creating your first user account, navigate to [http://localhost:8000](http://localhost:8000){:target="_blank"} and log in. 

From there, you can [create your first scene](/en/doc/tutorials/).

You may want to configure a [reverse proxy](#setup-a-reverse-proxy) to enable HTTPS.

If you want to edit the source code, refer to the [development guide](/en/doc/hosting/development). Or configure your instance by tuning the [environment variables](/en/doc/hosting/configuration).

To use your instance in production, you might want to set up email forwarding (allows account recovery and invite links), automated backups and an HTTPS reverse-proxy. You may also contact [Holusion](https://holusion.com) to buy a full-featured managed **eCorpus** instance.


## Advanced installation

### Base compose file
Copy and edit this base compose file:

```yaml
name: eCorpus
services:
  postgres:
    image: postgres:17
    restart: always
    shm_size: 128mb
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_DB: ${POSTGRES_DB:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-postgres} #change if it is ever susceptible to be externally accessible
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 1s
      timeout: 5s
      retries: 10
    volumes:
      - postgres_data:/var/lib/postgresql/data/
  app:
    image: ghcr.io/holusion/e-corpus:main
    ports:
      - "8000:8000"
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      DATABASE_URI: postgres://${POSTGRES_USER:-postgres}:${POSTGRES_PASSWORD:-postgres}@postgres:5432/${POSTGRES_DB:-postgres}
    healthcheck:
      interval: 1s
      timeout: 5s
      retries: 10
    volumes:
      - app_data:/app/files
volumes:
  postgres_data:
  app_data:
```

In the Docker image, `PUBLIC` is `false`: new scenes are not public by default. Docker also sets `HOSTNAME` to the container's ID, which is used for the emails' sender address: add `HOSTNAME` or `CONTACT_EMAIL` to the `app` environment to use your domain name. See [Configure an instance](/en/doc/hosting/configuration).

### Setup a reverse proxy

eCorpus does not handle SSL-termination. A reverse proxy should be placed in front of the instance to handle that.

The configuration's only specific requirements are to provide a `X-Forwarded-Host` and a `X-Forwarded-Proto` header to allow eCorpus to properly write redirects.

Where applicable, `client_max_body_size` or its equivalent should be appropriately large.

Here is an example of a basic NGINX configuration:

```
server {
  listen 80;
  listen [::]:80;
  server_name  your.domain.com;
  
  location / {
    return 301 https:// your.domain.com$request_uri;
  }
}

server {
  server_name your.domain.com;

  listen 443 ssl http2;
  listen [::]:443 ssl http2;
  add_header Content-Security-Policy "upgrade-insecure-requests;";

  # Handle SSL certificates here

  autoindex off;


  client_max_body_size 100M;
  proxy_buffering off;

  
  location = /robots.txt {
    log_not_found off;
    access_log off;
  }

  location / {
    #Proxy settings
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Port $server_port;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;
    proxy_pass http://localhost:8000;
  }
}
```


## Install without Docker

eCorpus can just as easily run outside docker by connecting to an external `PostgreSQL` database.
eCorpus can be executed outside a container if the required utilities are present and you have access to a `PostgreSQL` database.

### Database configuration

A PostgreSQL database (`>= 15`) is required. The database connection must be configured via the `DATABASE_URI` environment variable.

Alternatively, the set `PGHOST`, `PGPORT`, `PGUSER` (defaults to `$USER`), `PGDATABASE` (defaults to `$USER`) and `PGPASSWORD` (defaults to empty) can be used.

The `DATABASE_URI` variable may include all connection options, for example:

```
postgresql://user:password@localhost:5432/mydatabase
# SSL certificate authentication example:
postgres://host.docker.internal:5432/mydatabase?user=myuser&sslmode=verify-full&sslrootcert=/path/to/ca.pem&sslcert=/path/to/client-cert.pem&sslkey=/path/to/client-key.pem
# or via a Unix socket
socket:///var/run/postgresql/?db=mydatabase
```

### Installing the 3D tools

eCorpus uses [mesh2gltf](https://holusion.github.io/mesh2gltf/){:target="_blank"} to convert uploaded models to glTF, and [meshtinker](https://holusion.github.io/meshtinker/){:target="_blank"} to inspect and optimize them. Both must be in the eCorpus process's `PATH`. The Docker image already includes them.

On Linux x86_64, install the versions listed in the [requirements](./requirements#software-requirements) in `/usr/local`:

```bash
MESH2GLTF_VERSION=v0.2.0
curl -fL "https://github.com/Holusion/mesh2gltf/releases/download/$MESH2GLTF_VERSION/mesh2gltf-$MESH2GLTF_VERSION-x86_64-unknown-linux-gnu.tar.gz" \
  | sudo tar -xz -C /usr/local/bin --strip-components=1 --wildcards '*/mesh2gltf'

MESHTINKER_VERSION=v0.1.0
curl -fL "https://github.com/Holusion/meshtinker/releases/download/$MESHTINKER_VERSION/meshtinker-linux-x86_64.tar.gz" \
  | sudo tar -xz -C /usr/local --strip-components=1

command -v mesh2gltf meshtinker # both should be found
```

* meshtinker installs a `meshtinker` command in `bin/`, plus one `meshtinker-<command>` executable per command: keep them in the same folder. It runs on RHEL 8, Debian 10, Ubuntu 20.04 and later. On ARM, replace `x86_64` with `arm64`.
* mesh2gltf is a single executable. The Linux build needs glibc 2.34 or later: Debian 12, Ubuntu 22.04, RHEL 9 and later. There is no Linux ARM build: build it from source with Cargo.
* Without root, install them in `~/.local` (`-C ~/.local/bin` for mesh2gltf, `-C ~/.local` for meshtinker) without `sudo`, and add `~/.local/bin` to the service's `PATH`.

To update, install the new release over the old one. The tools' documentation covers other systems, checksums, building from source and each command: [holusion.github.io/mesh2gltf](https://holusion.github.io/mesh2gltf/){:target="_blank"} and [holusion.github.io/meshtinker](https://holusion.github.io/meshtinker/){:target="_blank"}.

### Use the latest release

See the list of [releases](https://github.com/Holusion/eCorpus/releases/) on GitHub.

```bash
VERSION=v0.4.1 # the latest release
curl -fL -o eCorpus.zip https://github.com/Holusion/eCorpus/releases/download/$VERSION/eCorpus-$VERSION.zip
unzip eCorpus.zip -d eCorpus
cd eCorpus
npm ci --omit=dev
NODE_ENV=production DIST_DIR="$PWD/client" npm start
```

The archive holds the server (`dist/`), the user interface (`client/`, hence `DIST_DIR`), the `migrations/` and the `templates/`. The [mesh2gltf and meshtinker](#installing-the-3d-tools) tools must be installed separately.

Optionally, configure a `systemd` service to run the application in the background:

```
[Unit]
Description=Ecorpus instance
After=network.target

[Service]
Environment=NODE_ENV=production
Environment=DIST_DIR=/path/to/eCorpus/client
WorkingDirectory=/path/to/eCorpus
ExecStart=npm start

[Install]
WantedBy=default.target
```

See the documentation of [environment variables](/en/doc/hosting/configuration) for more details on instance configuration.

### Install from the development branch

```bash
git clone --filter=blob:none --recurse-submodules https://github.com/Holusion/eCorpus
cd eCorpus
npm i # install project-wide dependencies
(cd source/voyager && npm i --legacy-peer-deps) # install DPO-Voyager's dependency
(cd source/server && npm i) # install server build dependencies
(cd source/ui && npm i) # install ui-specific dependencies
npm run build-ui # build the client JS bundle
npm run build-server # Transpile the server down to javascript
npm start # start your new eCorpus instance
```

`npm start` runs the instance with `EXPERIMENTAL=1` and `ROOT_DIR` at the repository root: it is a development setting. The [3D tools](#installing-the-3d-tools) are needed here too.

## Upgrading an instance

Back up the database and the files folder first (the `app_data` volume with Docker). Then:

* with Docker, fetch the new image (`docker compose pull`) and restart (`docker compose up -d`);
* without Docker, replace the archive's contents with the new release's, run `npm ci --omit=dev` again, update [mesh2gltf and meshtinker](#installing-the-3d-tools) if the [requirements](./requirements) changed, then restart the service.

Database migrations are applied automatically on startup.
