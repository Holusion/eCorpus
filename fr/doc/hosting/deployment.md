---
title:  Installation rapide
rank: 0
---

## Installation rapide


Création d'une instance minimale à des fins de tests (nécessite [Docker](https://docs.docker.com)):

```bash
docker compose -f oci://ghcr.io/holusion/e-corpus:app up
```

si la gestion des artefacts OCI ne fonctionne pas sur votre système, copiez le fichier [docker-compose.yml](#exemple-de-fichier-compose) ci-dessous.


Dans un navigateur, chargez [localhost:8000](http://localhost:8000){:target="_blank"}.


### Création du premier compte utilisateur

L'application se lance initialement en "mode ouvert", vous permettant la création d'un premier compte utilisateur en ligne de commande.

Après avoir démarré votre serveur local, ouvrez un autre terminal et exécutez la commande suivante :

```bash
curl -XPOST -H "Content-Type: application/json" -d '{"username":"<...>", "password":"<...>", "email":"<...>", "level": "admin"}' "http://localhost:8000/users"
```

> Remplacez `<...>` par votre nom d'utilisateur, votre mot de passe et votre adresse électronique.

Cette requête n'est acceptée que tant que l'instance n'a aucun utilisateur. Le mot de passe doit faire au moins 8 caractères.

Par la suite, d'autres comptes pourront être créés via l'interface web, dans la page "**utilisateurs**" de l'[administration](/fr/doc/advancedUses/userAdministration).

### Aller plus loin

Rendez-vous à l'adresse [localhost:8000](http://localhost:8000){:target="_blank"} et connectez-vous à l'aide de votre nouveau compte.

À partir de là, vous pouvez [créer votre première scène](/fr/doc/tutorials).

Si vous souhaitez éditer le code source, réferez-vous au [guide de développement](/fr/doc/hosting/development).

Pour configurer votre nouvelle instance, consultez la [documentation de configuration](/fr/doc/hosting/configuration).

## Installation avancée

### Exemple de fichier compose

Pour personnaliser l'installation, copier et éditer le fichier `docker-compose.yml` suivant:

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

Dans l'image Docker, `PUBLIC` vaut `false` : les nouvelles scènes ne sont pas publiques par défaut. Docker définit aussi `HOSTNAME` avec l'identifiant du conteneur, utilisé pour l'adresse d'expédition des emails : ajoutez `HOSTNAME` ou `CONTACT_EMAIL` aux variables d'environnement de `app` pour utiliser votre nom de domaine. Voir [Configurer une instance](/fr/doc/hosting/configuration).


### Mise en place d'un proxy inverse

eCorpus ne gère pas les terminaisons SSL. Pour utiliser le service en HTTPS, il est nécessaire de le placer derrière un _reverse proxy_.

Dans la plupart des cas on pourra utiliser la configuration par défaut du service choisi en vérifiant la présence de deux en-têtes: `X-Forwarded-Host` et `X-Forwarded-Proto`, nécessaires au bon fonctionnement d'eCorpus. La configuration `TRUST_PROXY` d'eCorpus doit aussi être activée.

Il est parfois aussi nécessaire d'augmenter la directive `client_max_body_size` (ou équivalent) pour accomoder des téléversements volumineux.

Exemple de configuration NGINX fonctionelle:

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


## Installation sans Docker

eCorpus peut être exécuté en dehors d'un conteneur si les utilitaires nécessaires sont présents et qu'un accès à une base de données `PosgreSQL` est configuré.

### Configuration de la base de données

Une base de données PostgreSQL (`>= 15`) est nécessaire. La connexion à la base de données doit être configurée via la variable d'environnement `DATABASE_URI`.

Sur debian ou ubuntu:
```bash
apt install postgresql postgresql-client
su postgres -c "createuser $myuser"
su postgres -c "createdb -O $myuser ecorpus"
```


> Alternativement, utiliser la variable d'environnement [DATABASE_URI](./configuration#database_uri) ou l'ensemble `PGHOST`, `PGPORT`, `PGUSER` (par défaut `$USER`), `PGDATABASE` (par défaut `$USER`) et `PGPASSWORD` (par défaut vide).


```
postgresql://user:password@localhost:5432/mydatabase
# Authentification par certificats SSL :
postgres://host.docker.internal:5432/mydatabase?user=myuser&sslmode=verify-full&sslrootcert=/path/to/ca.pem&sslcert=/path/to/client-cert.pem&sslkey=/path/to/client-key.pem"
# ou via un socket Unix
socket:///var/run/postgresql/?db=mydatabase
```


### Installer les outils 3D

eCorpus utilise [mesh2gltf](https://holusion.github.io/mesh2gltf/){:target="_blank"} pour convertir les modèles téléversés en glTF, et [meshtinker](https://holusion.github.io/meshtinker/){:target="_blank"} pour les inspecter et les optimiser. Les deux doivent être dans le `PATH` du processus eCorpus. L'image Docker les contient déjà.

Sous Linux x86_64, installez les versions indiquées dans les [exigences](./requirements#exigences-logicielles) dans `/usr/local` :

```bash
MESH2GLTF_VERSION=v0.2.0
curl -fL "https://github.com/Holusion/mesh2gltf/releases/download/$MESH2GLTF_VERSION/mesh2gltf-$MESH2GLTF_VERSION-x86_64-unknown-linux-gnu.tar.gz" \
  | sudo tar -xz -C /usr/local/bin --strip-components=1 --wildcards '*/mesh2gltf'

MESHTINKER_VERSION=v0.1.0
curl -fL "https://github.com/Holusion/meshtinker/releases/download/$MESHTINKER_VERSION/meshtinker-linux-x86_64.tar.gz" \
  | sudo tar -xz -C /usr/local --strip-components=1

command -v mesh2gltf meshtinker # les deux doivent être trouvés
```

* meshtinker installe une commande `meshtinker` dans `bin/`, et un exécutable `meshtinker-<commande>` par commande : gardez-les dans le même dossier. Il fonctionne sous RHEL 8, Debian 10, Ubuntu 20.04 et plus récents. Sur ARM, remplacez `x86_64` par `arm64`.
* mesh2gltf est un exécutable unique. La version Linux demande la glibc 2.34 ou plus récente : Debian 12, Ubuntu 22.04, RHEL 9 et plus récents. Il n'y a pas de version Linux ARM : compilez-le depuis les sources avec Cargo.
* Sans droits root, installez-les dans `~/.local` (`-C ~/.local/bin` pour mesh2gltf, `-C ~/.local` pour meshtinker) sans `sudo`, et ajoutez `~/.local/bin` au `PATH` du service.

Pour les mettre à jour, installez la nouvelle release par-dessus l'ancienne. La documentation des outils couvre les autres systèmes, les sommes de contrôle, la compilation depuis les sources et chaque commande : [holusion.github.io/mesh2gltf](https://holusion.github.io/mesh2gltf/){:target="_blank"} et [holusion.github.io/meshtinker](https://holusion.github.io/meshtinker/){:target="_blank"}.

### Utiliser la dernière release

Voir la liste des [releases](https://github.com/Holusion/eCorpus/releases/) sur GitHub.

```bash
VERSION=v0.4.1 # la dernière release
curl -fL -o eCorpus.zip https://github.com/Holusion/eCorpus/releases/download/$VERSION/eCorpus-$VERSION.zip
unzip eCorpus.zip -d eCorpus
cd eCorpus
npm ci --omit=dev
NODE_ENV=production DIST_DIR="$PWD/client" npm start
```

L'archive contient le serveur (`dist/`), l'interface (`client/`, d'où `DIST_DIR`), les `migrations/` et les `templates/`. Les outils [mesh2gltf et meshtinker](#installer-les-outils-3d) doivent être installés à part.

Eventuellement, configurer un service systemd pour exécuter l'application en arrière-plan:

```
[Unit]
Description=Ecorpus instance
After=network.target

[Service]
Environment=NODE_ENV=production
Environment=PGDATABASE=ecorpus
Environment=DIST_DIR=/path/to/eCorpus/client
WorkingDirectory=/path/to/eCorpus
ExecStart=npm start

[Install]
WantedBy=default.target
```

Voir la documentation des [variables d'environnement](/fr/doc/hosting/configuration) pour plus de détails sur la configuration de l'instance.

### Installer depuis la branche de développement

```bash
git clone --filter=blob:none --recurse-submodules https://github.com/Holusion/eCorpus
cd eCorpus
npm i #install project-wide dependencies
(cd source/voyager && npm i --legacy-peer-deps) #install DPO-Voyager's dependency
(cd source/server && npm i) #install server build dependencies
(cd source/ui && npm i) #install ui-specific dependencies
npm run build-ui #build the client JS bundle
npm run build-server #Transpile the server down to javascript
npm start #start your new eCorpus instance
```

`npm start` lance l'instance avec `EXPERIMENTAL=1` et `ROOT_DIR` à la racine du dépôt : c'est un réglage de développement. Les [outils 3D](#installer-les-outils-3d) sont nécessaires ici aussi.

## Mettre à jour une instance

Sauvegardez d'abord la base de données et le dossier des fichiers (le volume `app_data` avec Docker). Puis :

* avec Docker, récupérez la nouvelle image (`docker compose pull`) et relancez (`docker compose up -d`) ;
* sans Docker, remplacez le contenu de l'archive par celui de la nouvelle release, relancez `npm ci --omit=dev`, mettez à jour [mesh2gltf et meshtinker](#installer-les-outils-3d) si les [exigences](./requirements) ont changé, puis redémarrez le service.

Les migrations de la base de données s'appliquent automatiquement au démarrage.
