#!/usr/bin/env bash
# MonApp : installe (ou met à jour) le serveur chez alwaysdata (hébergement gratuit, sans carte bancaire).
# À lancer DANS la connexion SSH d'alwaysdata (pas besoin de sudo) :
#   curl -fsSL https://raw.githubusercontent.com/TONPSEUDO/TONDEPOT/main/serveur/installer-alwaysdata.sh | bash -s -- TONPSEUDO/TONDEPOT TONCOMPTE
# TONCOMPTE = le nom de ton compte alwaysdata (ce qui est avant « .alwaysdata.net »).
# Relancer la même commande = mise à jour. Le dossier « data » (comptes, messages) n'est JAMAIS touché.
set -euo pipefail

REPO="${1:-}"
ACCOUNT="${2:-}"
BRANCH="${3:-main}"
DIR="$HOME/www/monapp"
SRV="$DIR/serveur"

if ! echo "$REPO" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' || ! echo "$ACCOUNT" | grep -Eq '^[a-z0-9-]+$'; then
  echo "Il manque des informations. Commande complète :"
  echo "  curl -fsSL https://raw.githubusercontent.com/PSEUDO/DEPOT/main/serveur/installer-alwaysdata.sh | bash -s -- PSEUDO/DEPOT NOMDUCOMPTE"
  echo "(PSEUDO/DEPOT = ton dépôt GitHub public ; NOMDUCOMPTE = ton compte alwaysdata, en minuscules)"
  exit 1
fi

say() { printf '\n== %s\n' "$*"; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

say "1/3  Téléchargement du serveur depuis github.com/$REPO"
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
( cd "$src" && tar -cf - --exclude=./data --exclude=./web . ) | ( cd "$SRV" && tar -xf - )

say "2/3  Appli web"
if curl -fsSL "https://github.com/$REPO/releases/latest/download/MonApp-Web.zip" -o "$tmp/web.zip"; then
  rm -rf "$SRV/web"; mkdir -p "$SRV/web"
  if command -v unzip >/dev/null 2>&1; then unzip -q -o "$tmp/web.zip" -d "$SRV/web"; else python3 -m zipfile -e "$tmp/web.zip" "$SRV/web"; fi
  if [ ! -f "$SRV/web/index.html" ]; then
    inner="$(find "$SRV/web" -maxdepth 2 -name index.html | head -n 1)"
    [ -n "$inner" ] && cp -a "$(dirname "$inner")/." "$SRV/web/"
  fi
  echo "Appli web installée."
else
  echo "Pas d'appli web trouvée dans les « Releases » de ton dépôt (lance « Build Web » sur GitHub, puis relance cette commande). Le serveur marche quand même."
fi

say "3/3  Réglages du serveur"
mkdir -p "$SRV/data"
if [ ! -f "$SRV/data/config.json" ]; then
  code="$(LC_ALL=C tr -dc 'A-Z0-9' </dev/urandom | head -c 8 || true)"
  printf '{\n  "codeInscription": "%s",\n  "adressePublique": "https://%s.alwaysdata.net",\n  "trustProxy": true\n}\n' "$code" "$ACCOUNT" > "$SRV/data/config.json"
  echo "Réglages créés. Ton code d'inscription (à donner à tes potes) : $code"
else
  echo "Un fichier de réglages existe déjà (data/config.json) : je n'y touche pas."
  grep -q '"trustProxy"' "$SRV/data/config.json" || echo "  -> Ajoute cette ligne dans data/config.json, sinon les inscriptions seront limitées pour tout le monde à la fois :  \"trustProxy\": true,"
fi

cat <<FIN

Terminé : les fichiers sont dans $SRV
Dans le panneau d'alwaysdata (Web > Sites), réglages du site :
  Type             : Node.js
  Adresse          : $ACCOUNT.alwaysdata.net
  Commande         : node server.js
  Répertoire       : www/monapp/serveur
  Version Node.js  : 24 (22.13 minimum)
  Temps d'inactivité (Advanced, roue dentée) : 0
FIN
