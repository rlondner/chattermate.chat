# Dashboard text that stays in English (French admin UI)

Owner decision: the dashboard translates a curated set of common API error messages (`frontend/src/i18n/apiErrors.ts`, table `DETAIL_KEYS`). Everything below is shown in English even when the dashboard is in French. All emails sent by the backend stay English.

To translate more of these later: add the exact string to `DETAIL_KEYS` and an `errors.api.*` key to `frontend/src/locales/{en,fr}/errors.json`.

## Emails (all English, not translated)

- `backend/app/services/ticket_email.py` - ticket reply emails (subject set at line ~169, body built in the same module); `backend/app/services/ticket_email_reply.py` - inbound reply handling and quoted text.
- `backend/app/services/ops_alert.py` - operator alert email (subject `[ChatterMate alert] <kind>` and body).
- `backend/app/channels/email_control.py` - mailbox check email (subject `CHECK_SUBJECT` + token).
- `backend/app/channels/email.py` - outbound customer replies (default subject `Re: your message`).
- `backend/app/services/email_inbox_status.py`, `backend/app/channels/email_hosting.py`, `backend/app/channels/smtp_failover.py` - inbox status and SMTP plumbing messages.
- `backend/app/services/notifications.py`, `backend/app/services/chat_notifications.py` - notification texts.
- `backend/app/templates/help_center/{base,index,article}.html` - public help center pages (HTML, not email, but also English).
- `backend/app/journeys/templates/*.json` and `backend/app/services/journey_templates.py` - journey email/message templates.
- `backend/app/core/default_templates.py` and `backend/app/utils/text_template.py` - default message templates.
- Password reset / signup OTP emails (`/enterprise/signup/forgot-password`) are sent by the enterprise module outside `backend/app`; their messages and OTP texts are English as well.

## Backend `detail` strings not mapped (static strings, by file)

### `backend/app/api/agent.py`
- API configuration missing from your organization settings
- ChatterMate API configuration missing
- Invalid group IDs provided

### `backend/app/api/agent_actions.py`
- Action not found
- Failed to create action
- Failed to delete action
- Failed to list actions
- Failed to load action preview
- Failed to update action

### `backend/app/api/agent_logo.py`
- Agent has no customization
- Failed to upload logo

### `backend/app/api/ai_setup.py`
- ChatterMate API configuration missing
- Custom Models feature is not available in your current plan. Please upgrade to access this feature.
- Failed to get AI configuration
- Failed to setup AI configuration
- Failed to update AI configuration
- No active AI configuration found
- No active AI configuration found to update

### `backend/app/api/channels/accounts.py`
- Channel account not found
- Only WhatsApp numbers have a number status

### `backend/app/api/channels/email.py`
- Channel account not found
- Enter a valid email address
- Enter your SMTP server.
- SMTP username and password are required when an SMTP host is set
- That SMTP server isn't a public address.
- This address is already connected to another organization
- Too many tests this hour. Try again later.
- Use SMTP port 465, 587 or 2525.
- We couldn't send the test email. Try again in a minute.

### `backend/app/api/channels/line.py`
- Channel account not found
- Invalid LINE channel access token
- This LINE account is already connected to another organization

### `backend/app/api/channels/meta.py`
- Channel account not found
- No signup flow for this channel
- One-click connect is limited to selected accounts on this 
- Signup is not configured on this deployment for this channel. 
- That Page was not part of this signup
- That signup has expired — please connect again
- The ID entered is not an Instagram professional account ID
- This account is already connected to another organization

### `backend/app/api/channels/meta_signups.py`
- Channel account not found
- No signup to finish
- Not a choice this signup offers
- Not a login
- Not a login result
- That signup can't be kept
- That signup isn't known here
- Too many requests
- Unknown way to connect

### `backend/app/api/channels/slack.py`
- Channel account not found
- Could not save Slack settings
- Slack app credentials are not configured

### `backend/app/api/channels/sms.py`
- Channel account not found
- This number is already connected to another organization

### `backend/app/api/channels/telegram.py`
- Channel account not found
- Invalid bot token
- This bot is already connected to another organization

### `backend/app/api/channels/whatsapp_messaging.py`
- Channel account not found
- Conversation not found for this account
- Reconnect this number with its WhatsApp Business Account ID to manage templates

### `backend/app/api/channels/whatsapp_signup_assets.py`
- Unexpected response from Meta

### `backend/app/api/chat.py`
- Failed to count conversations
- Failed to fetch chat detail
- Failed to fetch recent chats
- Invalid UUID format

### `backend/app/api/crm.py`
- CRM is not connected
- Unknown CRM provider

### `backend/app/api/file_upload.py`
- Authentication required
- Failed to create S3 client
- Failed to download file
- Failed to retrieve file from S3
- File not found
- Invalid or expired link

### `backend/app/api/help_center/domain.py`
- Set a custom domain first.
- That domain is already in use.

### `backend/app/api/help_center/faqs.py`
- Another article already uses that URL path.
- FAQ not found
- That isn't a usable URL path — it can't be empty, or start with a 

### `backend/app/api/help_center/generation.py`
- A job of this type is already running.
- All knowledge sources already have FAQs. Delete a source's FAQs to regenerate it.
- Job not found
- No active AI configuration. Set up an AI model in AI Configuration first.
- No knowledge sources to generate from. Add knowledge first.
- That URL points to a blocked or internal host.
- Unknown knowledge source in selection.

### `backend/app/api/help_center/open_link.py`
- Publish the help center first.
- The help center is unavailable right now. Please try again shortly.

### `backend/app/api/help_center_images.py`
- Not found

### `backend/app/api/help_center_public.py`
- AI answers are not enabled
- Article not found
- Could not answer right now — please try again.
- Help center not found
- Not found
- Too many questions — please try again later.

### `backend/app/api/jira.py`
- Cannot enable Jira integration: Jira is not connected
- Failed to check priority availability
- Failed to create Jira issue
- Failed to get Jira issue types
- Failed to get Jira priorities
- Failed to get Jira projects
- Jira token expired and could not be refreshed
- No Jira connection found
- No Jira token found

### `backend/app/api/journeys.py`
- Journey not found
- Step not found
- Template not found

### `backend/app/api/knowledge.py`
- Invalid agent ID format
- Invalid org_id
- Invalid organization ID format
- Knowledge source has no vector database table
- Knowledge source not found or unauthorized access
- Link not found
- Queue item not found
- Unauthorized access to knowledge source
- Unauthorized access to organization

### `backend/app/api/knowledge_edits.py`
- Chunk not found
- Error deleting chunk
- Error deleting page
- Error updating chunk
- Error updating page
- Knowledge source has no vector database table
- Page not found
- Unauthorized access to knowledge source

### `backend/app/api/lead_capture.py`
- Assignment target user not found in this organization
- Failed to fetch lead capture config
- Failed to update lead capture config
- Lead Capture is not available in your current plan. Upgrade your plan to turn it on.

### `backend/app/api/mcp_tool.py`
- Association not found
- Command is required for STDIO transport
- Failed to delete MCP tool
- Local (STDIO) MCP servers are not available here. Connect a remote server over HTTP or SSE.
- MCP Tools feature is not available in your current plan. Please upgrade to access this feature.
- MCP tool not found
- MCP tool with this name already exists
- Not authorized to access this MCP tool
- Not authorized to access this agent
- Not authorized to delete this MCP tool
- Not authorized to update this MCP tool
- URL is required for SSE/HTTP transport

### `backend/app/api/notification.py`
- Failed to clear notifications
- Failed to delete notification
- Failed to fetch notification settings
- Failed to fetch notifications
- Failed to get unread count
- Failed to send test notification
- Failed to update notification
- Failed to update notification settings
- Failed to update notifications
- Notification not found

### `backend/app/api/organizations.py`
- Failed to check organization setup status

### `backend/app/api/roles.py`
- Organization already has a default role

### `backend/app/api/session_notes.py`
- A note needs some text
- Failed to add the note

### `backend/app/api/session_to_agent.py`
- A human is already handling this chat
- A teammate has this chat: only they, or someone who manages all chats, can do that
- Failed to close the chat
- Failed to get chat details after handing back
- Failed to get chat details after reassignment
- Failed to get chat details after routing
- Failed to get chat details after takeover
- Failed to hand the chat back to the AI
- Failed to read the chat back
- Failed to reassign chat
- Failed to reopen the chat
- Failed to route chat to a human
- Failed to send the reply
- Failed to take over chat
- Message not found
- The AI is already handling this chat
- This chat has no agent
- This chat is already open
- This chat is already waiting for a human
- This chat is closed

### `backend/app/api/shopify.py`
- Cannot enable Shopify integration: No installed Shopify shops found for this organization.
- Error checking Shopify connection status
- Error linking shop to organization
- Error retrieving connected agents
- Error retrieving organization domain
- Error retrieving shop configuration status
- Error updating organization domain
- Failed to delete shop
- Failed to save Shopify configuration to database.
- Insufficient permissions
- Invalid JSON payload
- Invalid session token: bad shop domain
- Invalid webhook signature
- Missing shop domain in payload
- Session token required
- Shop ID mismatch
- Shop not found
- Shop not linked to organization
- Shopify configuration not found for this agent
- This shop does not belong to your organization
- User not associated with an organization
- User not linked to organization
- shop_id is required

### `backend/app/api/sso.py`
- Sign-in provider not available

### `backend/app/api/ticket_db_connectors.py`
- Connector not found

### `backend/app/api/ticket_webhooks.py`
- Not found

### `backend/app/api/tickets.py`
- An AI run is already active for this ticket, or its run limit was reached
- No RCA document for this ticket
- No customer channel — link a conversation or set a customer email first
- No customer summary to send
- No pending proposal for this ticket
- Sending customer-visible replies requires manage_tickets
- This ticket is resolved — reopen it before running another investigation

### `backend/app/api/token.py`
- API key cannot be empty
- Failed to generate token
- Failed to revoke token
- Failed to verify token
- Invalid API key
- Invalid token format
- Missing or invalid Authorization header. Use 'Bearer YOUR_API_KEY'
- Token cannot be empty
- Token does not support revocation (missing JTI claim)
- Token is invalid or has been revoked
- Token widget_id does not match provided widget_id

### `backend/app/api/user_groups.py`
- Failed to add user to group
- Failed to remove user from group

### `backend/app/api/user_identities.py`
- Linked account not found

### `backend/app/api/users.py`
- Failed to register FCM token
- Invalid token payload
- Invalid token payload format

### `backend/app/api/webhooks/email.py`
- Invalid token
- Unknown account

### `backend/app/api/webhooks/line.py`
- Invalid signature
- Unknown account

### `backend/app/api/webhooks/meta.py`
- Invalid signature
- Invalid signed request
- Verification failed

### `backend/app/api/webhooks/slack.py`
- Invalid signature

### `backend/app/api/webhooks/sms.py`
- Invalid signature
- Invalid token
- Provider mismatch
- Unknown SMS provider
- Unknown account

### `backend/app/api/webhooks/telegram.py`
- Invalid webhook secret
- Unknown account

### `backend/app/api/widget.py`
- Authentication required. Token must be obtained from /api/v1/generate-token endpoint with valid API key.
- Failed to process end chat
- Invalid token
- Not authenticated
- Too many requests. Try again shortly.
- Unauthorized - Token required
- Widget mismatch
- Widget not found

### `backend/app/api/widget_apps.py`
- Failed to get widget app
- Failed to list widget apps

### `backend/app/api/widget_frame.py`
- No launcher logo
- Widget not found

### `backend/app/api/workflow.py`
- Failed to get workflow

### `backend/app/api/workflow_node.py`
- Failed to get workflow nodes
- Failed to replace workflow nodes
- Node not found
- Node not found or could not be updated

## Dynamic `detail=f"..."` strings (not mappable by exact match), count per file

- `backend/app/api/agent.py`: 2
- `backend/app/api/agent_actions.py`: 1
- `backend/app/api/analytics.py`: 2
- `backend/app/api/channels/email.py`: 1
- `backend/app/api/channels/meta.py`: 2
- `backend/app/api/channels/sms.py`: 1
- `backend/app/api/chat.py`: 1
- `backend/app/api/crm.py`: 1
- `backend/app/api/jira.py`: 1
- `backend/app/api/journeys.py`: 2
- `backend/app/api/knowledge.py`: 9
- `backend/app/api/knowledge_edits.py`: 1
- `backend/app/api/organizations.py`: 3
- `backend/app/api/shopify.py`: 3
- `backend/app/api/token.py`: 1
- `backend/app/api/users.py`: 4
- `backend/app/api/widget_apps.py`: 4
- `backend/app/api/workflow_node.py`: 2

Also English: details raised outside `backend/app/api` (`backend/app/core/auth.py` dynamic permission messages, `backend/app/core/file_validation.py`, `backend/app/services/image_security.py`, `backend/app/services/agent_quota.py`, `backend/app/utils/rate_limit.py`, `backend/app/utils/agno_utils.py`), password-reset/OTP messages, toast/page titles outside the translated areas, and FastAPI validation messages (`msg`; replaced by one generic translated sentence in the dashboard).
