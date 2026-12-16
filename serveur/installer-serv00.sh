#!/usr/bin/env bash
# MonApp : installe (ou met à jour) le serveur chez Serv00 (hébergement gratuit, sans carte bancaire).
# À lancer DANS la connexion SSH de Serv00 (pas de sudo) :
#   curl -fsSL https://raw.githubusercontent.com/PSEUDO/DEPOT/main/serveur/installer-serv00.sh | bash -s -- PSEUDO/DEPOT PORT DOMAINE
# PORT    = le numéro de port réservé dans le panneau (Ports)
# DOMAINE = l'adresse du site créée dans le panneau (par ex. monapp.moncompte.serv00.net)
# Relancer la même commande = mise à jour. Le dossier « data » (comptes, messages) n'est JAMAIS touché.
set -euo pipefail

REPO="${1:-}"
PORT="${2:-}"
DOMAIN="${3:-}"
BRANCH="${4:-main}"
DIR="$HOME/monapp"
SRV="$DIR/serveur"

if ! echo "$REPO" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' || ! echo "$PORT" | grep -Eq '^[0-9]{4,5}$' || ! echo "$DOMAIN" | grep -Eq '^[A-Za-z0-9.-]+\.[A-Za-z]+$'; then
  echo "Il manque des informations. Commande complète :"
  echo "  curl -fsSL https://raw.githubusercontent.com/PSEUDO/DEPOT/main/serveur/installer-serv00.sh | bash -s -- PSEUDO/DEPOT PORT DOMAINE"
  echo "(PSEUDO/DEPOT = ton dépôt GitHub public ; PORT = le port réservé ; DOMAINE = l'adresse du site, sans https://)"
  exit 1
fi

say() { printf '\n== %s\n' "$*"; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

say "1/4  Node.js (il faut la version 22.13 ou plus récente)"
mkdir -p "$HOME/bin"
if [ -x /usr/local/bin/node24 ]; then
  ln -fs /usr/local/bin/node24 "$HOME/bin/node"
  [ -x /usr/local/bin/npm24 ] && ln -fs /usr/local/bin/npm24 "$HOME/bin/npm"
  echo "Node 24 sélectionné."
elif [ -x /usr/local/bin/node22 ]; then
  ln -fs /usr/local/bin/node22 "$HOME/bin/node"
  echo "Node 22 sélectionné."
fi
NODE="$HOME/bin/node"
[ -x "$NODE" ] || NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then echo "Node.js introuvable sur ce compte. Envoie-moi cette ligne et je t'aide."; exit 1; fi
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number); if (a<22||(a===22&&b<13)) { console.log("Node "+process.versions.node+" est trop ancien (il faut 22.13 minimum)."); process.exit(1) } else console.log("Node "+process.versions.node+" : parfait.")'

say "2/4  Téléchargement du serveur depuis github.com/$REPO"
mkdir -p "$SRV"
if ! curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" -o "$tmp/depot.tar.gz"; then
  echo "Téléchargement impossible : vérifie le nom du dépôt ($REPO), qu'il est PUBLIC, et que la branche s'appelle « $BRANCH »."
  exit 1
fi
tar -xzf "$tmp/depot.tar.gz" -C "$tmp"
src="$(find "$tmp" -maxdepth 2 -type d -name serveur | head -n 1)"
if [ -z "$src" ] || [ ! -f "$src/server.js" ]; then
  echo "Le dossier « serveur » (avec server.js) est introuvable dans ton dépôt : envoie-le d'abord sur GitHub."
  exit 1
fi
find "$SRV" -mindepth 1 -maxdepth 1 ! -name data ! -name web -exec rm -rf {} +
( cd "$src" && find . -mindepth 1 -maxdepth 1 ! -name data ! -name web -exec cp -R {} "$SRV"/ \; )

if curl -fsSL "https://github.com/$REPO/releases/latest/download/MonApp-Web.zip" -o "$tmp/web.zip"; then
  rm -rf "$SRV/web"; mkdir -p "$SRV/web"
  if command -v unzip >/dev/null 2>&1; then unzip -q -o "$tmp/web.zip" -d "$SRV/web"; else python3 -m zipfile -e "$tmp/web.zip" "$SRV/web"; fi
  echo "Appli web installée."
else
  echo "Pas d'appli web dans les « Releases » de ton dépôt (lance « Build Web » sur GitHub, puis relance cette commande). Le serveur marche quand même."
fi

say "3/4  Réglages du serveur"
mkdir -p "$SRV/data"
if [ ! -f "$SRV/data/config.json" ]; then
  code="$(LC_ALL=C tr -dc 'A-Z0-9' </dev/urandom | head -c 8 || true)"
  printf '{\n  "codeInscription": "%s",\n  "adressePublique": "https://%s",\n  "trustProxy": true\n}\n' "$code" "$DOMAIN" > "$SRV/data/config.json"
  echo "Réglages créés. Ton code d'inscription (à donner à tes potes) : $code"
else
  echo "Un fichier de réglages existe déjà (data/config.json) : je n'y touche pas."
  grep -q '"trustProxy"' "$SRV/data/config.json" || echo "  -> Ajoute cette ligne dans data/config.json, sinon les inscriptions seront limitées pour tout le monde à la fois :  \"trustProxy\": true,"
fi

say "4/4  Démarrage automatique"
cat > "$DIR/monapp-start.sh" <<STARTEOF
#!/bin/sh
# Lance MonApp s'il ne tourne pas déjà (appelé par le cron toutes les 10 minutes et au redémarrage).
cd "$SRV" || exit 1
if pgrep -u "\$(id -un)" -f "$NODE server.js" >/dev/null 2>&1; then exit 0; fi
PORT=$PORT IP=127.0.0.1 nohup "$NODE" server.js >> "$SRV/data/serveur.log" 2>&1 < /dev/null &
STARTEOF
chmod +x "$DIR/monapp-start.sh"
pkill -u "$(id -un)" -f "$NODE server.js" 2>/dev/null || true
sleep 1
"$DIR/monapp-start.sh"
sleep 4
if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  echo "Le serveur tourne (port $PORT)."
else
  echo "Le serveur ne répond pas encore. Dernières lignes du journal :"
  tail -n 15 "$SRV/data/serveur.log" 2>/dev/null || true
fi
if ( crontab -l 2>/dev/null | grep -v monapp-start.sh; echo "@reboot $DIR/monapp-start.sh"; echo "*/10 * * * * $DIR/monapp-start.sh" ) | crontab - 2>/dev/null; then
  echo "Redémarrage automatique programmé (cron)."
else
  echo "Je n'ai pas pu programmer le cron tout seul : ajoute-le dans le panneau (Cron jobs) : */10 * * * *  $DIR/monapp-start.sh"
fi

cat <<FIN

Terminé : les fichiers sont dans $SRV
Teste : https://$DOMAIN/api/health  (depuis ton téléphone, en 4G)
FIN
