# OpenClaw Agent ECS Deployment

This guide uses the simple deployment path you described:

- GitHub hosts the repository.
- Alibaba Cloud ECS runs the Node service.
- SSH is used for deployment.
- Nginx exposes the service over HTTP/HTTPS.
- systemd keeps the Node process running.

## 1. Server Prerequisites

On the ECS instance:

```bash
sudo apt update
sudo apt install -y git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Create a service user and app directory:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin openclaw
sudo mkdir -p /opt/openclaw-agent
sudo chown openclaw:openclaw /opt/openclaw-agent
```

## 2. Clone And Build

Replace the repository URL with your GitHub URL:

```bash
sudo -u openclaw git clone git@github.com:YOUR_ORG/openclaw-agent.git /opt/openclaw-agent
cd /opt/openclaw-agent
sudo -u openclaw npm ci
sudo -u openclaw npm run build
```

For future updates:

```bash
cd /opt/openclaw-agent
sudo -u openclaw git pull
sudo -u openclaw npm ci
sudo -u openclaw npm run build
sudo systemctl restart openclaw-agent
```

## 3. Configure Environment

Create `/opt/openclaw-agent/.env` from `.env.example` and fill real values:

```bash
sudo -u openclaw cp .env.example .env
sudo -u openclaw nano .env
```

Required values:

```text
PORT=3000
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
WECOM_CORP_ID=
WECOM_APP_AGENT_ID=
WECOM_APP_SECRET=
WECOM_AIBOT_ID=
WECOM_AIBOT_SECRET=
STAFF_DEFAULT_USERIDS=
OPENCLAW_ADMIN_BASE_URL=
OPENCLAW_BIND_BASE_URL=
IDENTITY_BINDING_SECRET=
INTERNAL_API_TOKEN=
```

LLM values are optional. If omitted, the service uses the deterministic rule-based workflow:

```text
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://your-llm-provider.example.com/v1
LLM_API_KEY=
LLM_MODEL=
LLM_TEMPERATURE=0
```

## 4. Apply Supabase Migration

Run `supabase/migrations/0001_agent_mvp.sql` in the Supabase SQL editor, or through your migration tooling.

The service expects these tables to exist before the first production request:

- `wecom_contacts`
- `openclaw_users`
- `user_identity_map`
- `support_cases`
- `case_events`
- `case_context_snapshots`
- `agent_runs`
- `notifications`

## 5. Install systemd Service

```bash
sudo cp /opt/openclaw-agent/deploy/openclaw-agent.service.example /etc/systemd/system/openclaw-agent.service
sudo systemctl daemon-reload
sudo systemctl enable openclaw-agent
sudo systemctl start openclaw-agent
sudo systemctl status openclaw-agent
```

Check logs:

```bash
sudo journalctl -u openclaw-agent -f
```

## 6. Configure Nginx

Copy the example and update `server_name`:

```bash
sudo cp /opt/openclaw-agent/deploy/nginx-openclaw-agent.conf.example /etc/nginx/sites-available/openclaw-agent
sudo nano /etc/nginx/sites-available/openclaw-agent
sudo ln -s /etc/nginx/sites-available/openclaw-agent /etc/nginx/sites-enabled/openclaw-agent
sudo nginx -t
sudo systemctl reload nginx
```

Add HTTPS with either Alibaba Cloud certificates or Certbot. The final public endpoint should look like:

```text
https://agent.example.com/api/wecom/unhandled-issue
```

## 7. Configure Enterprise WeChat Robot Tool

Configure the robot/API-MCP tool named `record_unhandled_issue` to call:

```text
POST https://agent.example.com/api/wecom/unhandled-issue
```

Payload:

```json
{
  "wecom_userid": "{{user_id}}",
  "wecom_chatid": "{{chat_id}}",
  "question": "{{user_question}}",
  "reason": "{{reason}}",
  "context": {}
}
```

The robot can show the returned `message` directly to the user.

## 8. Smoke Test

Health check:

```bash
curl https://agent.example.com/health
```

Expected:

```json
{"ok":true}
```

Unhandled issue test:

```bash
curl -X POST https://agent.example.com/api/wecom/unhandled-issue \
  -H "Content-Type: application/json" \
  -d '{
    "wecom_userid": "test_user",
    "wecom_chatid": "test_chat",
    "question": "OpenClaw plugin startup failed",
    "reason": "robot cannot answer",
    "context": {}
  }'
```

Expected shape:

```json
{
  "ok": true,
  "case_no": "OC-...",
  "message": "...",
  "decision": "need_binding"
}
```

For an end-to-end bound-user test, insert or create an active mapping in `user_identity_map` first.

Internal endpoints under `/api/internal/*` require:

```text
Authorization: Bearer <INTERNAL_API_TOKEN>
```
