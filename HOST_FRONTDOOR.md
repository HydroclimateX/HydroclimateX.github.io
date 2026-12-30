# Host Nginx front door

The Alibaba Cloud host Nginx owns public ports 80 and 443. The Docker
proxy listens only on `127.0.0.1:18080` and `127.0.0.1:18443`. Six app
domains share this proxy. The apex and www stay on GitHub Pages.

## Current LAN-only setup

Nextcloud sync is local. Do not open ports 18080, 18443 or 18082 in the
security group. Do not modify FRP or `/etc/nginx/sites-available/default`.
The former default site referenced a missing Nextcloud certificate and
prevented all application hosts from starting. Its activation symlink is
backed up outside the enabled directory. Keep that site disabled.

The separate default in `/etc/nginx/conf.d/hcx-reject-unknown.conf` matches
[the repository template](host-nginx/hcx-reject-unknown.conf). It rejects
unknown TLS names and HTTP hosts. Preserve the certificate and TLS options
on this default. Without them the six local probes passed but Cloudflare
returned 525 on this host. Do not install two default servers for a port.
Check `nginx -t` before reloading. A rollback to the former default requires
a valid cloud certificate, a functioning tunnel and removal of the conflicting
default from the enabled configuration first.

Use the LAN-only command below for changes to the proxy. No proxy rebuild
is needed for a Pages change.

```bash
sudo FRONTDOOR_ALLOW_CLOUD_UNAVAILABLE=1 ./deploy-host-frontdoor.sh
```

## Legacy deployment with public Nextcloud

From the server checkout:

```bash
cd /opt/hydroclimatex-wasp/repo
git pull --ff-only origin main
docker compose config --quiet
sudo ./deploy-host-frontdoor.sh
```

The script verifies `https://cloud.hydroclimatex.com/status.php` before and
after the cutover, checks all six existing certificates, starts the Docker
proxy on loopback, runs `nginx -t`, and gracefully reloads the host Nginx. It
does not stop or restart Nextcloud or FRP. A rollback snapshot is retained
under `/opt/hydroclimatex-wasp/state/frontdoor-backups/`. It also updates the
existing certificate-renewal command so successful renewals reload both the
Docker proxy and the host Nginx. The host proxy disables upstream TLS session
reuse because all six SNI names share the same loopback TLS endpoint.

If Cloud/FRP is already unavailable but the six application sites must be
restored independently, use the explicit recovery mode:

```bash
sudo FRONTDOOR_ALLOW_CLOUD_UNAVAILABLE=1 ./deploy-host-frontdoor.sh
```

This skips only the Cloud/FRP availability checks. All certificate, loopback,
Docker Nginx, host Nginx, and six application endpoint checks still run. The
script does not edit the Cloud virtual host, `/etc/nginx/sites-available/default`,
or FRP; `cloud.hydroclimatex.com` may remain unavailable until its tunnel is
repaired separately. Host and public endpoint checks retry briefly while a
graceful Nginx reload replaces the old workers, so a transient old certificate
does not trigger an immediate rollback.

## Verify

For LAN-only installations omit the frps and cloud checks.

```bash
sudo ss -ltnp | grep -E ':(80|443|18080|18443|18082)\b'
sudo systemctl is-active nginx frps
sudo docker compose ps
sudo nginx -t

curl -fsS https://cloud.hydroclimatex.com/status.php
curl -fsS https://wasp.hydroclimatex.com/api/health
curl -fsS https://lisflood.hydroclimatex.com/health
curl -fsS https://analytics.hydroclimatex.com/health
curl -fsS https://telemetry.hydroclimatex.com/config.json
curl -fsS https://wqm.hydroclimatex.com/health
curl -fsS https://synthesis.hydroclimatex.com/health
```

Confirm in a Nextcloud client that an existing synchronized file can still be
updated in both directions. Check the public certificates with:

```bash
for domain in wasp lisflood analytics telemetry wqm synthesis; do
  echo | openssl s_client -connect "$domain.hydroclimatex.com:443" \
    -servername "$domain.hydroclimatex.com" 2>/dev/null \
    | openssl x509 -noout -subject -dates
done
```

## Diagnose 521 before redeploying

Run `./deploy-host-frontdoor.sh --check-public` from a client. Run
`./deploy-host-frontdoor.sh --check` on the ECS host to compare Docker
(18443), host Nginx (443) and public HTTPS. Both modes are read-only, check
all six apps plus LISFLOOD runner readiness, and return nonzero on any transport error or non-200 response.
They never contact Nextcloud. HTTP 000 indicates a transport or TLS failure.
Check the first failing layer before changing anything.

- Docker fails locally — inspect container health, port bindings, and certificates.
- Docker works, host fails — check `sudo nginx -t`, listening sockets and
  `sudo journalctl -u nginx -n 30 --no-pager`. If Nginx is inactive and
  the configuration is valid with 80 and 443 free, start the existing service.
- Both work, public fails — verify Cloudflare's origin A/AAAA records against
  the current ECS public IP, proxy mode, origin TLS port, security group and
  firewall rules for Cloudflare's current source ranges. A proxied lookup
  returns edge addresses. Do not run a bootstrap that expects the ECS IP in
  public DNS. The apex and www use Pages independently.

For LAN-only Nextcloud, first confirm all clients resolve and reach the LAN
server with a valid certificate while the tunnel is unavailable. Check shares,
WebDAV and renewal dependencies before retiring the cloud virtual host, DNS
record and dedicated FRP mapping. Keep the shared Nginx and any unrelated FRP
mappings intact. Use the explicit recovery mode above for application deploys.

A 200 response from LISFLOOD `/health` checks the web tier only. If
`/api/lisflood/ready` reports 507, check free space on the cache mount.
The runner requires 15 GiB free. See [storage recovery](lisflood_runner/README.md#low-storage-recovery).
