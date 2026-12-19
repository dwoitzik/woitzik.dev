---
title: "Azure Firewall Forced Tunneling"
description: "Terraform template for Azure Firewall with forced tunneling. Routes all internet-bound traffic through the firewall without breaking Windows VMs or Managed Identities."
date: "2026-02-28"
repoURL: "https://github.com/dwoitzik/terraform-azurerm-firewall-forced-tunneling"
---

Forced tunneling in Azure sends all internet-bound traffic through Azure Firewall. Wired up the obvious way in Terraform, it hits a cycle error, and the default route breaks Windows activation and Azure AD authentication.

This template fixes the resource ordering and adds the bypass routes those services need.

### What's Included

- Resource ordering that avoids the cycle error on forced tunneling deployments
- KMS bypass routes for the two addresses Microsoft documents, so Windows VMs activate
- Entra ID bypass route, so sign-ins do not depend on a firewall rule (this traffic is not inspected)
- Optional firewall logging to a Log Analytics workspace (v0.3.0)
- Dynamic IP Group fed from spoke CIDRs, no hardcoded IP addresses in rules
- FQDN application policy for Windows Update and core Microsoft services

Free and MIT licensed. See the [full module](/templates/).
