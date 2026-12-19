# Solveur ASTAP distant

Le site reste sur Vercel. Seul un petit service tourne sur la VM (par exemple
`presearch.opossum-polaris.ts.net`) : il reçoit l'aperçu PNG envoyé par le
site, lance ASTAP et renvoie le fichier de solution. La rotation et le miroir
sont toujours calculés et enregistrés côté site.

Vercel ne peut pas joindre une adresse Tailscale privée (`100.x`). On expose
donc le service local avec **Tailscale Funnel**, qui fournit une URL HTTPS
publique sur le nom `*.ts.net`. Le port 80 (Apache) de la VM n'est pas touché :
Funnel écoute sur le port 443 public et redirige vers le port local 8787.

## 1. Installer ASTAP sur la VM (Debian/Ubuntu)

```bash
sudo apt update
sudo apt install -y python3 wget ca-certificates
wget -O /tmp/astap_amd64.deb 'https://sourceforge.net/projects/astap-program/files/linux_installer/astap_amd64.deb/download'
# Sur une VM ARM, remplacer astap_amd64.deb par astap_aarch64.deb.
wget -O /tmp/d80_star_database.deb 'https://sourceforge.net/projects/astap-program/files/star_databases/d80_star_database.deb/download'
sudo apt install -y /tmp/astap_amd64.deb /tmp/d80_star_database.deb
ls -l /opt/astap/astap /opt/astap/astap_cli
```

La base D80 (environ 1,3 Go) couvre les champs de 0,15° à 6°. Si la VM manque
de place, `d50_star_database.deb` (environ 900 Mo) suffit pour les images
actuelles mais s'arrête à 0,2°.

Sur une VM sans écran, le binaire `astap` (interface graphique) s'arrête avec
`cannot open display`. Utiliser le binaire sans interface fourni par ASTAP :
mettre `ASTAP_PATH=/opt/astap/astap_cli` dans `/etc/astap-solver.env`.

## 2. Installer le micro-service

Copier `solver/astap_server.py` et `solver/astap-solver.service` sur la VM,
puis depuis la VM :

```bash
sudo install -m 755 astap_server.py /usr/local/bin/astap_server.py
sudo install -m 644 astap-solver.service /etc/systemd/system/astap-solver.service
SECRET=$(openssl rand -hex 32)
echo "Secret à recopier dans Vercel : $SECRET"
sudo tee /etc/astap-solver.env >/dev/null <<EOF
PLATE_SOLVER_SECRET=$SECRET
ASTAP_PATH=/opt/astap/astap_cli
PLATE_SOLVER_PORT=8787
EOF
sudo chmod 600 /etc/astap-solver.env
sudo systemctl daemon-reload
sudo systemctl enable --now astap-solver
curl -s http://127.0.0.1:8787/health
```

La réponse attendue est `{"ok": true, "astap": true}`. Le service n'écoute que
sur `127.0.0.1` ; c'est Tailscale Funnel qui le rend accessible en HTTPS.

## 3. Exposer le service avec Tailscale Funnel

Toujours sur la VM :

```bash
sudo tailscale funnel --bg 8787
sudo tailscale funnel status
```

Au premier usage, Tailscale demande d'autoriser la fonctionnalité Funnel dans
la console d'administration du tailnet (lien affiché par la commande). Vérifier
ensuite depuis une connexion hors tailnet (par exemple en 4G) :

```bash
curl https://presearch.opossum-polaris.ts.net/health
```

Réponse attendue : `{"ok": true, "astap": true}`.

## 4. Configurer Vercel

Dans les variables d'environnement du projet Vercel (Production, et Preview si
besoin), ajouter :

- `PLATE_SOLVER_URL=https://presearch.opossum-polaris.ts.net` (sans `/` final)
- `PLATE_SOLVER_SECRET=<la même valeur que SECRET sur la VM>`

Puis redéployer, car une variable d'environnement ne s'applique qu'aux nouveaux
déploiements. Pour tester en local, mettre les deux mêmes variables dans
`.env.local`.

Quand `PLATE_SOLVER_URL` est défini, le site utilise ce service au lieu
d'`ASTAP_PATH`. Si la VM est éteinte, si le secret est faux ou si l'image n'est
pas résoluble, l'enregistrement continue et la rotation reste vide (un message
est écrit dans les logs Vercel).

## Sécurité

- `POST /solve` exige `Authorization: Bearer <PLATE_SOLVER_SECRET>`.
- L'image est limitée à 20 Mio et doit être un PNG.
- Un seul calcul ASTAP tourne à la fois (environ 150 Mo de mémoire).
- `GET /health` est public mais ne renvoie que l'état du service.
- Pour changer le secret : modifier `/etc/astap-solver.env` sur la VM
  (`sudo systemctl restart astap-solver`), puis `PLATE_SOLVER_SECRET` dans
  Vercel et redéployer.

## Test manuel

```bash
curl -sS -X POST 'https://presearch.opossum-polaris.ts.net/solve?ra=12.944582&spd=111.677171&fov=0.5' \
  -H "Authorization: Bearer $SECRET" \
  -H 'Content-Type: image/png' \
  --data-binary @preview.png
```

Le service renvoie le fichier `.ini` d'ASTAP (`PLTSOLVD=T`), ou une erreur 422
si aucune solution n'est trouvée.
