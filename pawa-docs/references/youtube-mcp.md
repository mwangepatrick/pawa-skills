# YouTube video workflow for PawaPos documentation

Use this guide when a PawaPos docs article needs an embedded video hosted on the PawaPos YouTube channel. The YouTube server is a community MCP that calls Google's YouTube Data and Analytics APIs; it is separate from the documentation-only pawa-wp MCP.

## One-time Google Cloud setup

1. In Google Cloud Console, select or create a project.
2. Enable YouTube Data API v3 and YouTube Analytics API.
3. Configure the OAuth consent screen. If the app is in Testing, add the Google account that owns the PawaPos channel as a test user.
4. Create OAuth credentials as a Web application and set the authorized redirect URI to http://localhost:3456/callback.
5. Configure the MCP using the generated OAuth client ID and secret. Do not paste either value into chat, source control, documentation, or MCP config committed to the repository.
6. Grant the requested scopes only to the intended Google account:
   - https://www.googleapis.com/auth/youtube
   - https://www.googleapis.com/auth/youtube.upload
   - https://www.googleapis.com/auth/youtube.readonly
   - https://www.googleapis.com/auth/yt-analytics.readonly

The server's auth_setup stores OAuth client credentials in ~/.youtube-mcp/credentials.json; access and refresh tokens go in ~/.youtube-mcp/token.json. Keep these local files private and out of backups or shared folders that are not approved for secrets. On Windows, confirm how the server resolves ~ before provisioning files.

## First authorization

When the MCP returns an authorization URL, open it in a browser and sign in to the account that owns the intended channel. Review the account and requested scopes, then grant consent. Google redirects to the local callback at port 3456; re-run the MCP tool after authorization. Do not share the callback URL, authorization code, client secret, or token contents.

If the MCP needs a fresh token, repeat the browser consent flow. Never ask the user to paste OAuth credentials or tokens into chat.

## Upload and document a video

1. Confirm the target channel/account and the requested visibility before uploading. Use Unlisted for an article-only video unless the user requests public discovery. Unlisted links can still be shared by anyone who has them.
2. Review title, description, audience settings, and visibility before the upload call. Uploading transmits the video and metadata to YouTube; only do this when the user has asked for the upload.
3. Read back the resulting video ID, visibility, and watch URL from the MCP. Do not claim success without a successful read-back.
4. Add the video to a docs article only after checking the article's existing content and verifying the actual embed/player behavior. Use the pawa-wp MCP for article changes, honoring the user's draft/publish instruction. Keep article publication separate from video upload.
5. Report both outcomes independently: YouTube upload/visibility and docs article draft/publication. Do not expose OAuth files or tokens.

## Troubleshooting and limits

- http://localhost:3456/callback must be reachable by the MCP's temporary local callback listener during consent.
- Google OAuth app Testing mode restricts authorization to configured test users and may require reauthorization as tokens expire.
- YouTube API quotas and OAuth verification requirements are controlled by Google and can change; consult the current Google Cloud Console and official API documentation.
- If callback, API enablement, or channel access fails, report the exact step and error without requesting secret values in chat.
