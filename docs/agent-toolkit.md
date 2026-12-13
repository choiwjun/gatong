# Built with the AWS Agent Toolkit

Gatong was built by an AI coding agent (Claude Code) with the **AWS Amplify skill (`aws-amplify`, v3) from the Agent Toolkit for AWS**.

## Install

The skill was first added on 2026-12-12 from the toolkit's own repository ([aws/agent-toolkit-for-aws](https://github.com/aws/agent-toolkit-for-aws), `skills/core-skills/aws-amplify`). On 2026-12-13 it was installed again through the AWS CLI, which also records it:

```text
$ aws --version
aws-cli/2.43.7 Python/3.14.10 Linux/7.0.0-1018-aws exe/x86_64.ubuntu.24

$ aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code
  Installed aws-amplify (v3) to Claude Code — <claude-code skills folder>.

$ aws agent-toolkit list-installed-skills
{
    "skills": [
        {
            "agent": "Claude Code",
            "name": "aws-amplify",
            "path": "<claude-code skills folder>/aws-amplify/SKILL.md"
        }
    ]
}
```

## What the agent used it for

| Step | Command or file | Where to see it |
|---|---|---|
| Gen 3 app and build settings | [`amplify.jsonc`](../amplify.jsonc): `preview` and `production` environments, the Next.js adapter as the build step | this repository |
| Connect Bedrock without access keys | `aws amplifygen3 integration connect bedrock` (integration `notice_ai`, type `aws:bedrock:model`), which scopes the app's IAM session to that model | [`src/lib/bedrock.ts`](../src/lib/bedrock.ts) has no credentials |
| Deploy | `aws amplifygen3 deploy --env preview`, 11 successful deploys from 2026-12-12 to 2026-12-13 | the live preview URL in the README |
| Keep production for a person | The skill's rule 3: the agent may deploy `preview` but waits for a human yes before `deploy -e production` | production gets its first deploy only after the owner says yes |
| Security headers | CSP and HSTS set from Next.js `headers()`, as the skill's security section says (`amplify.jsonc` has no headers setting) | [`next.config.ts`](../next.config.ts) |
