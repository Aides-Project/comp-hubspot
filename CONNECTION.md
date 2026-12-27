# HubSpot connection review

The package has no OAuth credentials or permission to register a service. Local installation exercises the component contract. Real reads remain unavailable until the host has a reviewed registration for the right environment, package identity and connector tools.

## Authorizing a test portal

1. Obtain customer and organization approval for a test portal containing synthetic records. Keep the testing and production registrations separate. Record the review, expiry, distribution eligibility, public identity and portal outside this package. Check [HubSpot’s custom connector guide](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/create-a-custom-mcp-connector) and [listing requirements](https://developers.hubspot.com/docs/apps/developer-platform/list-apps/listing-your-app/app-marketplace-listing-requirements). A free CRM account alone does not establish eligibility.
2. Only the approved service operator configures the OAuth relay. The provider redirect is the reviewed relay issuer followed by `/callback`. The desktop receives the relay response at `http://127.0.0.1:{port}/oauth/hubspot`. Keep the connector secret on the relay. Each authorization leg needs its own state and PKCE S256 challenge. Validate the issuer and exact MCP audience `https://mcp.hubspot.com` at exchange and refresh.
3. Verify the authenticated portal and stable user with the provider. The subject binds both as `portalID:userID`. Only the identical numeric portal ID is a valid resource. `read` is the host’s local permission. HubSpot determines available grants when the user installs the connector. Check the actual grant against the reviewed read permissions. If the issuer, subject, audience, permissions or installation trust cannot be verified, leave sign-in unavailable. Do not substitute a service key, REST request or generic OAuth route.
4. Independently inspect the full [tool descriptions](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/remote-mcp-server-tools), parameter schemas and results in the authorized test environment. Review only `get_user_details`, `discover_hubspot_schema`, `search_crm_objects` and `get_crm_objects`. Compare the complete reviewed descriptors with the host’s digests. Confirm portal and user fields, read visibility, sensitive data restrictions, pipelines, activity completeness, association filters, sort, offsets and totals. Synthetic replies are provisional. Deny any changed tool until reviewed again.
5. On both devices, enable only the required Area operations and display use. Verify that two portals with the same contact and deal IDs never share results. Check custom stages and two contacts with the same name. Compare close dates on both UTC week boundaries, tasks due now and after now, partial activity visibility and hidden next activity dates with the test CRM. Missing evidence must never produce a confident follow-up suggestion.
6. Confirm that only a manual page action opens an MCP session. A widget may reuse only the matching foreground count for up to 60 seconds. Test a second device, a failed refresh, a different connection and expiry. None may reuse the old value. Check that no CRM fields reach models, chat history, files, search, notifications or unrelated Areas. Test offline recovery, rate limits, revoked grants, a late reply after disconnect and changed tool definitions. Retain only redacted counts and statuses as evidence.

## Local verification

Run the [development checks](README.md#development) with the CLI matching the source revision as described there. Inspect the ZIP with the same CLI and use an isolated debug AidesServer supporting the negotiated capabilities. Set AIDES_DEBUG_SERVER to the absolute path of that debug executable. Both tests use a disposable home directory and a loopback port. No live account is needed.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/hubspot-1.0.0.zip
node test/isolated.mjs dist/hubspot-1.0.0.zip
node "$(dirname "$AIDES_COMPONENT_CLI")/isolated.mts" dist/hubspot-1.0.0.zip
~~~

Check that the client and server both require service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1. Test English and Simplified Chinese page and widget previews at all three sizes in normal, empty, error and denied states. Contract fixtures exercise shape and caller restrictions. The host must separately check the connection, numeric IDs, record ownership, timestamps, authorization and expiry.

## Disconnect and recovery

Remove the selected portal or disable the actions in its Area. Disconnect the account in the workspace and check remote revocation with the administrator. Local removal alone cannot confirm remote revocation. Retest pending requests and both clients. After restoring approval, reconnect interactively, verify the same subject and reselect resources and operations. Leave previously disabled queries off. This version creates no CRM dataset to migrate. For rollback, remove the local test installation and check the Area for stale bindings.
