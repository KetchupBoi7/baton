# Code signing with SignPath Foundation

Baton is code-signed for free by [SignPath Foundation](https://signpath.org), which signs open-source projects.
Signing stops Windows' "unknown publisher" warning, and over time it lets Smart App Control and
SmartScreen trust Baton. Microsoft builds that trust per publisher, so the warnings fade as more
people install signed releases. They don't vanish on day one.

Until signing is set up, `.github/workflows/release.yml` publishes unsigned installers. Nothing else changes.

## One-time setup (maintainer)

1. **Turn on two-factor authentication** on your GitHub account. SignPath requires it for everyone on the project.
2. **Apply** at <https://signpath.org> with:
   - the repository: https://github.com/KetchupBoi7/baton
   - the download page: https://ketchupboi7.github.io/baton/
   - the license: MIT (see `LICENSE`)
   - a description, for example: "Baton is a Windows desktop app that keeps one chat going across the free AI chat
     websites you are signed in to, handing the conversation to the next one when one reaches its limit."
3. When you're accepted, in SignPath:
   - Add the predefined trusted build system **GitHub.com** to the organization and link it to the project.
   - Install the [SignPath GitHub App](https://github.com/apps/signpath) on this repository.
   - Create the project with the slug **`baton`** and a signing policy with the slug **`release-signing`**.
   - Add two artifact configurations, **`app`** and **`installer`**, from the XML below.
   - Create an API token for a user who can submit signing requests.
4. In this GitHub repository (Settings → Secrets and variables → Actions):
   - Secret **`SIGNPATH_API_TOKEN`**: the API token.
   - Variable **`SIGNPATH_ORGANIZATION_ID`**: your SignPath organization ID.

The next version tag you push is then signed. Each release waits for you to approve
its two signing requests on signpath.io (the workflow waits for up to an hour per request).

## Artifact configurations

Check these against SignPath's artifact configuration docs when you add them. They expect the
product name and version to be enforced on every signed file.

`app`: the app folder (a zip of `release/win-unpacked`); only Baton's own `Baton.exe` is signed:

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <parameters>
    <parameter name="version" required="true" />
  </parameters>
  <zip-file>
    <pe-file path="Baton.exe" product-name="Baton" product-version="${version}">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

`installer`: the installer (a zip holding `Baton-Setup.exe`):

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <parameters>
    <parameter name="version" required="true" />
  </parameters>
  <zip-file>
    <pe-file path="Baton-Setup.exe" product-name="Baton" product-version="${version}">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

## After signing works

- Check a release: `Get-AuthenticodeSignature "$env:USERPROFILE\Downloads\Baton-Setup.exe"` should say `Valid`.
- Turn on the updater's own signature check: add `"publisherName": ["SignPath Foundation"]` (the
  name exactly as it appears in the certificate) under `build.win` in `package.json`. Updates that
  aren't signed by that publisher are then refused.
- The uninstaller that NSIS writes stays unsigned; Windows doesn't block uninstallers the same way.
- Then submit Baton to winget (`wingetcreate new <installer URL>`), which goes far more smoothly with a signed installer.
