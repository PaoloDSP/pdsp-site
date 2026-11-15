# pdsp.fr — site statique

Pas de build, pas de dépendance : du HTML, du CSS et les polices hébergées en local (pas d'appel à Google Fonts, donc rien à déclarer côté RGPD).

```
index.html
assets/css/style.css
assets/img/avatar.webp
assets/fonts/*.woff2   (Inter, Space Grotesk, JetBrains Mono — licence OFL)
```

## À compléter avant la mise en ligne

Tout ce qui est entre crochets `[...]` dans `index.html` : lien GitHub de Printer Monitor, stack, nombre de LAN et de joueurs, e-mail, liens GitHub / stream / CV, associations, dates des notes, mois du bloc /now.

Pour remplacer un cadre « [Capture...] » par une image :

```html
<div class="project__media"><img src="assets/img/printer-monitor.webp" alt="Tableau de bord de Printer Monitor"></div>
```

## Déploiement sur le serveur

```bash
# depuis ton PC
rsync -avz --delete ./ utilisateur@serveur:/var/www/pdsp.fr/

# sur le serveur
sudo chown -R www-data:www-data /var/www/pdsp.fr
```

Bloc nginx (à adapter au chemin et aux certificats que tu utilises déjà) :

```nginx
server {
    listen 443 ssl http2;
    server_name pdsp.fr www.pdsp.fr;
    root /var/www/pdsp.fr;
    index index.html;

    # ssl_certificate / ssl_certificate_key : garder tes lignes actuelles (certbot)

    location / {
        try_files $uri $uri/ =404;
    }

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    add_header X-Content-Type-Options nosniff;
    add_header Referrer-Policy strict-origin-when-cross-origin;
}
```

Puis : `sudo nginx -t && sudo systemctl reload nginx`.

Pense à garder une copie de l'ancien site avant d'écraser le dossier.
