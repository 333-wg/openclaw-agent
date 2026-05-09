# 企业微信智能机器人插件配置

## 目标

当企业微信智能机器人无法基于角色设定和知识库直接回答，或用户问题需要进一步排查、执行任务、访问用户上下文、人工确认时，机器人调用后端接口记录问题。

## 插件接口

```text
POST https://your-domain.com/api/wecom/unhandled-issue
```

本地开发时可以先用内网穿透或测试域名映射到：

```text
http://localhost:3000/api/wecom/unhandled-issue
```

## 请求字段

```json
{
  "wecom_userid": "{{user_id}}",
  "wecom_chatid": "{{chat_id}}",
  "question": "{{user_question}}",
  "reason": "{{reason}}",
  "context": {}
}
```

字段说明：

```text
wecom_userid  企业微信用户 ID，单聊回写时使用
wecom_chatid  群聊会话 ID，群聊回写时使用
question      用户原始问题
reason        机器人判断无法直接回答的原因
context       机器人侧可传递的额外上下文
```

## 同步返回

后端会返回：

```json
{
  "ok": true,
  "case_no": "OC-20260508-0001",
  "message": "问题已记录，处理完成后会在当前对话同步结果。"
}
```

机器人可以把 `message` 直接展示给用户。

## 角色提示词建议

把下面这段加入企业微信智能机器人的角色设定：

```text
当你无法基于知识库给出确定答案，或问题需要进一步排查、执行任务、访问用户上下文或人工确认时，不要编造答案。你必须调用 record_unhandled_issue 工具记录问题，并告知用户：问题已记录，处理完成后会在当前对话同步结果。
```

## 后续异步回写

后端保存 `wecom_userid` / `wecom_chatid` / `case_no` 后，Agent 或工作人员处理完成时，通过企业微信 AI Bot `sendMessage` 发回原机器人对话。

```text
单聊：使用 wecom_userid
群聊：优先使用 wecom_chatid
```

## 工作人员通知

Agent 无法解决、高风险或需要人工判断时，后端通过企业微信自建应用向工作人员发送 `textcard` 消息。

消息里应包含：

```text
工单号
用户问题
问题分类
优先级
Agent 已完成的分析
建议处理动作
工单链接
```

## 必需环境变量

```text
PORT
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
WECOM_CORP_ID
WECOM_APP_AGENT_ID
WECOM_APP_SECRET
WECOM_AIBOT_ID
WECOM_AIBOT_SECRET
STAFF_DEFAULT_USERIDS
OPENCLAW_ADMIN_BASE_URL
```
