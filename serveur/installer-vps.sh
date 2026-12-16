#!/usr/bin/env bash
# MonApp : installe (ou met à jour) le serveur sur une machine Ubuntu / Debian toujours allumée
# (par exemple une machine gratuite Oracle Cloud « Always Free »).
#
# Utilisation, depuis la machine, en une seule ligne (remplace TONPSEUDO/TONDEPOT par ton dépôt GitHub public) :
#   curl -fsSL https://raw.githubusercontent.com/TONPSEUDO/TONDEPOT/main/serveur/installer-vps.sh | sudo bash -s -- TONPSEUDO/TONDEPOT
#
# Ce que fait ce script :
#   1. installe Node.js 24 (le serveur demande Node 22.13 ou plus récent) ;
#   2. télécharge le dossier « serveur » de ton dépôt GitHub dans /opt/monapp/serveur ;
#   3. télécharge l'appli web (MonApp-Web.zip, publiée par « Build Web ») dans /opt/monapp/serveur/web ;
#   4. crée un service « monapp » qui démarre tout seul au démarrage de la machine et se relance en cas de plantage ;
#   5. installe Tailscale (pour l'adresse https fixe), sans le configurer à ta place.
# Relancer le script = mettre à jour. Le dossier « data » (comptes, messages) n'est JAMAIS touché.
set -euo pipefail

REPO="${1:-}"
BRANCH="${2:-main}"
DIR=/opt/monapp
SRV="$DIR/serveur"

if [ -z "$REPO" ] || ! echo "$REPO" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'; then
  echo "Il manque le nom de ton dépôt GitHub, sous la forme  pseudo/depot  (exemple : jean/mon-app)."
  echo "Commande complète :  curl -fsSL https://raw.githubusercontent.com/pseudo/depot/main/serveur/installer-vps.sh | sudo bash -s -- pseudo/depot"
  exit 1
fi
if [ "$(id -u)" -ne 0 ]; then
  echo "Ce script doit être lancé avec « sudo » (voir la commande en haut du fichier)."
  exit 1
fi
if ! command -v apt-get >/dev/null 2>&1; then
  echo "Ce script est prévu pour Ubuntu ou Debian (apt-get introuvable)."
  exit 1
fi

say() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
export DEBIAN_FRONTEND=noninteractive

say "1/5  Outils de base"
apt-get update -y
apt-get install -y curl ca-certificates tar unzip

say "2/5  Node.js"
need_node=1
if command -v node >/dev/null 2>&1; then
  v="$(node -p 'process.versions.node')"
  major="${v%%.*}"; rest="${v#*.}"; minor="${rest%%.*}"
  if [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 13 ]; }; then need_node=0; fi
fi
if [ "$need_node" -eq 1 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
echo "Node.js $(node -v) installé."

say "3/5  Téléchargement du serveur depuis github.com/$REPO"
id monapp >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin monapp
mkdir -p "$SRV"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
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
# On remplace les fichiers du serveur, mais on garde « data » et « web »
find "$SRV" -mindepth 1 -maxdepth 1 ! -name data ! -name web -exec rm -rf {} +
( cd "$src" && tar -cf - --exclude=./data --exclude=./web . ) | ( cd "$SRV" && tar -xf - )

say "4/5  Appli web"
if curl -fsSL "https://github.com/$REPO/releases/latest/download/MonApp-Web.zip" -o "$tmp/web.zip"; then
  rm -rf "$SRV/web"; mkdir -p "$SRV/web"
  unzip -q -o "$tmp/web.zip" -d "$SRV/web"
  # Si le zip contient un dossier unique, on en sort les fichiers
  if [ ! -f "$SRV/web/index.html" ]; then
    inner="$(find "$SRV/web" -maxdepth 2 -name index.html | head -n 1)"
    [ -n "$inner" ] && cp -a "$(dirname "$inner")/." "$SRV/web/"
  fi
  echo "Appli web installée."
else
  echo "Pas d'appli web trouvée dans les « Releases » de ton dépôt (lance « Build Web » sur GitHub, puis relance ce script). Le serveur marche quand même."
fi
mkdir -p "$SRV/data"
chown -R monapp:monapp "$DIR"

say "5/5  Service qui démarre tout seul"
cat > /etc/systemd/system/monapp.service <<UNIT
[Unit]
Description=MonApp serveur
After=network-online.target
Wants=network-online.target

[Service]
User=monapp
WorkingDirectory=$SRV
Environment=PORT=3000
ExecStart=$(command -v node) server.js
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT
# Petite commande « monapp-maj » pour mettre à jour plus tard
cat > /usr/local/bin/monapp-maj <<UPD
#!/usr/bin/env bash
curl -fsSL https://raw.githubusercontent.com/$REPO/$BRANCH/serveur/installer-vps.sh | bash -s -- $REPO $BRANCH
UPD
chmod +x /usr/local/bin/monapp-maj
systemctl daemon-reload
systemctl enable monapp >/dev/null 2>&1
systemctl restart monapp
sleep 3
if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
  echo "Le serveur MonApp tourne : $(curl -fsS http://127.0.0.1:3000/api/health)"
else
  echo "Le serveur ne répond pas encore. Regarde pourquoi avec :  sudo journalctl -u monapp -n 60 --no-pager"
fi

if ! command -v tailscale >/dev/null 2>&1; then
  say "Tailscale (adresse https fixe)"
  curl -fsSL https://tailscale.com/install.sh | sh
fi

cat <<FIN

Terminé.
  - Voir ce que fait le serveur :   sudo journalctl -u monapp -f      (Ctrl + C pour quitter)
  - Redémarrer :                    sudo systemctl restart monapp
  - Mettre à jour plus tard :       sudo monapp-maj
Il reste à connecter Tailscale (voir le guide) :
  sudo tailscale up
  sudo tailscale funnel --bg 3000
FIN
