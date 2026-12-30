# Security Policy

All security-related issues in **Tree Style Tab for Chrome** are handled with the utmost importance and care. Thank you for helping keep users safe through responsible disclosure.

> **Do not open public GitHub issues, pull requests, or discussions for security vulnerabilities.**

## Supported Versions

Security fixes are prioritized for the latest release published on `main` and the Chrome Web Store.

| Version                            | Supported                                |
| ---------------------------------- | ---------------------------------------- |
| Latest (`main` / Chrome Web Store) | Yes                                      |
| Older versions                     | No (please update to the latest release) |

## Reporting a Vulnerability

### 1. Preferred: Email

Send your report to **[contact@daas.llc](mailto:contact@daas.llc)** with the subject line:

```text
[SECURITY] treestyletab-chrome: <short summary>
```

### 2. Alternative: Private Draft Security Advisory

If you prefer GitHub, submit a private report via this repository's **Security → Advisories → Report a vulnerability** page. Reports submitted there remain private between you and the maintainers until a fix is released and disclosure is coordinated.

## Response Targets

- **Acknowledgment:** Within 48 hours of receipt.
- **Triage & initial assessment:** Within 5 business days.
- **Remediation & disclosure:** Coordinated with the reporter once a fix is verified and released. We ask that you keep vulnerability details confidential until a patched version is available.

## Vulnerability Report Template

Please include as much of the following information as possible so we can investigate and remediate quickly:

```markdown
### Security Issue Type

<!-- e.g., XSS, CSP bypass, privilege escalation, external API bypass,
     Incognito/privacy leak, confused deputy, dependency/supply chain, DoS -->

### Severity & Impact

<!-- Who is affected, what can an attacker achieve, and what preconditions apply?
     (e.g., malicious website, compromised renderer, rogue external extension, local user) -->

### Affected Version & Component

- Extension version:
- Chrome version & OS:
- Affected file(s) / feature(s):

### Reproduction Steps

1.
2.
3.

### Proof of Concept / Evidence

<!-- Minimal PoC code, screenshots, console logs, or error output -->

### Patch Identified?

- [ ] Yes (describe the proposed fix or attach a patch/diff below)
- [ ] No

### Proposed Remediation (if applicable)

### Additional Context

<!-- Related CWE/CVE IDs, upstream Tree Style Tab impact, disclosure timeline,
     or preferred attribution credit name/handle -->
```

## Scope Notes

Because this extension is a Chrome MV3 port derived from [piroor/treestyletab](https://github.com/piroor/treestyletab), if a vulnerability also affects upstream Tree Style Tab, please mention that in your report so we can help coordinate responsible disclosure with upstream when appropriate.
