# Changelog

## Unreleased

### Added

- Preview the HubSpot tasks due widget offline in three sizes with a sample count, check time and coverage. No HubSpot request is made.

### Upgrade

- Update the client and workspace host to Aides 0.8.6 or later for the new connector directory and widget previews. Portal permissions and the 60-second limit on live results stay unchanged.

## 1.0.0

### Added

- Filter HubSpot deals by pipeline, stage, owner and close date. Inspect associated contacts, recent activity and open tasks in English or Simplified Chinese.
- Follow the Skill to review this week’s deals in the native page. Missing activity or task access leaves the result unknown.
- Show a short-lived count of pending tasks due in one portal with a timestamp and incomplete coverage indicator.

### Security

- Require a reviewed user connection, the selected portal and explicit read permissions for native display. Only the page can request live CRM data. The widget cannot renew a result in the background.

### Upgrade

- For the first installation check service group support on both ends. Existing HubSpot access is not imported. Select a portal and enable only the queries you need.
