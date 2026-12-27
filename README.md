# HubSpot for Aides

[简体中文](README.zh-Hans.md)

## Overview

Review deals that may need a follow-up before they close. The native page uses one HubSpot portal at a time. It can show the deal, related contacts, recent activity and open tasks without creating a task or sending a message.

Live registration is still pending. You can use the Skill as a guide while your administrator checks whether a reviewed connection is available.

## Features

- List sales pipelines and their stages, including custom stages. Filter deals by pipeline, owner ID, stage and expected close date.
- Inspect a deal’s contacts, up to 12 recent activity types and times, and open tasks. Verify the IDs when names match. Open the original deal or contact in HubSpot after confirming the destination.
- Review open deals expected to close this week. A suggestion requires a visible, empty next activity date and no open associated task. Missing access or incomplete evidence leaves the follow-up unknown.
- Check how many pending tasks are due across the portal. The widget shows only the recent count, time and coverage for the selected portal.

## Getting started

1. Enable HubSpot in the intended Area. Connect through the workspace host and sign in to the intended HubSpot account. Check the portal and user before granting read access for native display. Enter the numeric portal ID, for example `12345`. Use separate connections for other accounts.
2. Enable the queries you need. Start with pipelines, stages and deals. To check follow-ups, also allow activity, task and follow-up reads. Contact lookup and the portal-wide task count are separate choices.
3. Open **HubSpot deals and tasks**, verify the portal and choose **Load pipelines**. Select a pipeline by ID. Use **Choose stage** if you need a stage filter. Enter an owner ID rather than a login ID. Either leave both dates blank or provide both in `YYYY-MM-DD` format. The range includes both days and covers at most 366 days in UTC. Choose **Show deals**.
4. Select a deal by ID to inspect its associations. Verify the portal and browser account before opening an original. Check the result time and coverage. Request the next page if indicated, even after an empty filtered page. Each query supports up to five pages. Narrow the filters or check HubSpot directly if results remain incomplete.

In **Edit widgets**, preview **HubSpot tasks due** in small (1×1), medium (2×1, default) or large (2×2). The preview uses a fictional task count and works offline. It never reads your portal.

For the dashboard widget, choose the same connection and portal. Choose **Refresh tasks due** on the native page. Open the widget to return to that portal. The widget can reuse that result on the same device for at most 60 seconds with unchanged permission. After expiry, open the page, sign in if needed and request the count again. The count covers up to 100 verified tasks due by the query time. A partial count is a lower bound. An unavailable count is unknown.

## Examples

Ask “Which deals are expected to close this week and have no follow-up planned?” The Skill explains how to check in the native page. Keep customer records out of chat.

Choose a pipeline and select **Review follow-up this week**. This uses the selected stage and owner and checks up to four deals per page before filtering, from Monday through Sunday in UTC. For a `review` row, verify the original deal and decide whether to follow up. For `unknown`, check activity and task access or verify the history in HubSpot. A missing activity does not establish that the customer has never been contacted.

## Requirements

Both client and workspace host need Aides 0.8.6 or later, presentation v4, the HubSpot adapter and matching `service:1`, `ecosystemServices:2`, `serviceGroups:1` and `widgetPresentation:1` capabilities. For live access you need network connectivity, an approved connection, an authorized HubSpot account and any required organization approval. [Tool availability](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/remote-mcp-server-tools) depends on the subscription, portal and user. The component makes no purchases or plan changes.

If the panel is missing, check permissions and update both the client and host. If sign-in is unavailable, ask the administrator to check registration and connector approval. For expired access, reconnect the same user and verify the portal and actions again. If offline, reconnect before retrying. Wait for a rate limit to clear. Restart at page one after a data conflict.

## Permissions

Only an explicit page action can query the [HubSpot remote MCP server](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server). The host sends approved identifiers, filters and field selections under the signed-in user's permissions. It handles OAuth with PKCE through a reviewed relay. Never paste credentials into a form or chat.

The native page clears CRM results after 60 seconds. Run a new check if necessary. The Skill cannot retrieve them. The widget does not query HubSpot. No activity bodies, background sync, model inputs, training, indexing, vector storage, exports or cross-customer reuse are enabled. The [HubSpot Developer Terms](https://legal.hubspot.com/hs-developer-terms) apply.

Disable a query or remove a portal in the Area to stop local use. Disconnect the account and verify revocation in HubSpot. Ask an administrator to remove the connector there if necessary. Uninstalling this package leaves CRM records unchanged. When upgrading or reinstalling, recheck the portal, display permission and disabled actions.

## Development

Use Node.js 24.12 or later. For this unreleased source, use a matching development CLI and SDK supporting `connectors/` and Widget presentation 1 until the [pinned tools](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020) support both. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in that checkout. Before installation, check that `inspect` lists service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1 under hostRequirements.

~~~sh
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/hubspot-1.0.0.zip dist/hubspot-1.0.0.zip.sha256
~~~

See [connection and verification](CONNECTION.md) before isolated tests. A local ZIP grants no service access and has no publication status.

## Contributing

Use synthetic fixtures. Follow [the contribution guide](CONTRIBUTING.md) and update both languages, the tests and [changelog](CHANGELOG.md).

## License

[MIT](LICENSE) covers the package. Access to CRM records remains subject to customer authorization.
