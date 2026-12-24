# Deployment, storage and DNS

The pattern is nnxyz's (`jthingelstad/nnxyz`): a private, versioned archive bucket; a public
web bucket read only by CloudFront; media published once and write-once; pages deployed from
main by GitHub Actions through an OIDC role that cannot write media or change infrastructure.

## Stacks (us-east-1, account `<account>`)

| Stack              | Template                 | Holds                                                                                                                                                           |
| ------------------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `poap-certificate` | `infra/certificate.json` | ACM certificate for `poap.thingelstad.xyz`, DNS validated                                                                                                       |
| `poap-storage`     | `infra/storage.json`     | `poap-storage-archive-…` (private, every version kept) and `poap-storage-web-…` (private, CloudFront reads it)                                                  |
| `poap-site`        | `infra/site.json`        | Distribution with origin access control, cache and header policies, index function, 24-month access log without client addresses, no alarm (retired 2026-11-03) |
| `poap-delivery`    | `infra/delivery.json`    | GitHub OIDC roles: read-only build, main-only deployment denied `PutObject` under `art/` and `raster/`                                                          |

Live ids and ARNs are in `infra/deployment.json`; `tools/bootstrap-infra.mjs` writes them.

## Bootstrap, once

With the `cloud-engineer` identity:

```sh
npm ci
npm run infra:plan     # creates change sets for every stack and prints them
npm run infra:apply    # executes them in order and prints the DNS records
```

Add the two DNS records to the `thingelstad.xyz` Route 53 zone stack
(`config/dns-thingelstad-xyz-stack.yaml` in `projects-sysadmin`, by pull request and
deploy; hosts are relative to `thingelstad.xyz`): the ACM validation CNAME, kept for
renewal, and `poap` → the CloudFront domain. Both are there today. DNS moved from Namecheap
BasicDNS to Route 53 on 2026-10-27; Namecheap is still the registrar. When ACM shows
ISSUED:

```sh
npm run infra:attach   # gives the distribution its alias and certificate
```

Then set the repository variable `AWS_DEPLOY_ROLE_ARN` to the deployment role ARN the
script printed. From then on every push to main deploys.

## Media, once

```sh
POAP_ARCHIVE=../poap-archive npm run media:build     # media/ from the archive's artwork
AWS_PROFILE=cloud-engineer npm run media:publish     # upload only keys the bucket lacks
git add data/media.json
```

`media:publish` uses `If-None-Match: *`, so an existing key is never replaced; a new
rendering needs a new key. `media:verify` is read-only. Pages reference media by URL; the
dev server proxies media paths to CloudFront once `deliveryUrl` is set, and serves the
local `media/` folder before that.

## Every push to main

`.github/workflows/ci.yml`: lint, format, types, tests, Ruff, audit, cfn-lint, infrastructure
and data validation; CodeQL; a credential-free build with link, metadata and published-media
checks and Chromium checks at desktop and phone widths; then, on main, the deployment job
uploads changed pages, invalidates the distribution with one wildcard path (`/*`) and
compares delivered bytes with the build. CloudFront bills invalidations per path and `/*`
counts as one; published media is write-once, so refreshing it changes nothing. Media is
never uploaded by a deploy. Objects are stored uncompressed and the distribution
compresses them (gzip or brotli) only for clients that send Accept-Encoding.

## DNS

| Type  | Host                    | Target                                           |
| ----- | ----------------------- | ------------------------------------------------ |
| CNAME | `poap`                  | the CloudFront domain in `infra/deployment.json` |
| CNAME | the ACM validation host | the ACM validation value                         |

Both records are printed by the bootstrap script, and both are code in the
`thingelstad.xyz` Route 53 zone stack (`config/dns-thingelstad-xyz-stack.yaml` in
`projects-sysadmin`). A change is a pull request and a deploy of that stack, never a
console edit. Namecheap is the registrar only.
