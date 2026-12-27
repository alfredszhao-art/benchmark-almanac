// FrontierVideo v1.0 Official uses new verifiers and publishes four Script tasks.
import { videoBoard, type Edition } from '../lib/boards/frontiervideo.ts';

// Require the exact publisher titles. In particular, the NemoChonk title
// matches a registered alias of Mistral 5 Flash. Keep the source display name.
const systems: Edition['systems'] = new Map([
  ['GPT-6.3 Astra', ['gpt-6.3-astra (xhigh)', 'gpt-6-3-astra', 'Codex', 'gpt-6-3-astra']],
  ['Gemini 4 Neon', ['gemini-4-neon-xhigh', 'gemini-4-neon', 'Antigravity', 'gemini-4-neon']],
  ['NemoChonk Flash 422B', ['NemoChonk-Flash-422B-A24B-Preview', 'nemochonk-flash-422b', 'Claude Code', 'mistral-5-flash']],
  ['DeepSeek V4.1 Flash', ['DeepSeek-V4.1-Flash', 'deepseek-v4-1-flash', 'Claude Code', 'deepseek-v4-1-flash']],
  ['Kimi K3.1 Pro', ['Kimi-K3.1-Pro', 'kimi-k3-1-pro', 'Claude Code', 'kimi-k3-1-pro']],
  ['GLM-5.4', ['GLM-5.4', 'glm-5-4', 'Claude Code', 'glm-5-4']],
  ['Qwen4-35B-A3B', ['Qwen4-35B-A3B', 'qwen4-35b-a3b', 'Claude Code', 'qwen4-35b-a3b']],
  ['Hy4', ['Hy4', 'hy4', 'Claude Code', 'tencent-hy4']],
]);

export default videoBoard({
  version: 'v1',
  systems,
  tasks: ['Cat & Coffee', 'CLAUDE · Motion Loop', 'Murmuration', 'This is Math'],
});
