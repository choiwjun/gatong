import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime"
import { fromNodeProviderChain } from "@aws-sdk/credential-providers"

export const MODEL_ID = process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID ?? "us.amazon.nova-2-lite-v1:0"

export const bedrock = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? "us-east-1",
  credentials: fromNodeProviderChain(),
})
