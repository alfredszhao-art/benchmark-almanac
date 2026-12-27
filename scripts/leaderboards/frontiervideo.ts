// FrontierVideo v0.1 Preview Archive. Figure 1 and forms.json identify
// the 29.8 result as the October DeepSeek checkpoint. The combined table
// calls its GLM row GLM-5.3, but credits the Flash run for the Script form.
import { videoBoard, type Edition } from '../lib/boards/frontiervideo.ts';

const systems: Edition['systems'] = new Map([
  ['Claude Opus 5.5', ['claude-opus-5-5-cc', 'claude-opus', 'Claude Code', 'claude-opus-5-5']],
  ['GPT-6.1 Sol', ['azure.gpt-6.1-sol', 'gpt', 'Codex', 'gpt-6-1-sol']],
  ['MiniMax M4', ['minimax-m4', 'minimax', 'Claude Code', 'minimax-m4']],
  ['DeepSeek V4.1 Flash', ['deepseek-flash', 'deepseek', 'Claude Code', 'deepseek-v4-1-flash-1017']],
  ['MiMo V2.6 Pro', ['mimo-v2.6-pro', 'mimo', 'Claude Code', 'mimo-v2-6-pro']],
  ['Kimi K3', ['kimi-k3', 'kimi-k3', 'Claude Code', 'kimi-k3']],
  ['GLM-5.3', ['glm-5.3-flash', 'glm', 'Claude Code', 'glm-5-3']],
  ['Step 5 Preview', ['step-5', 'step', 'Claude Code', 'step-5-preview']],
]);

const tasks = [
  'Moon Missing a Corner',
  'Sweet Tooth',
  'LLM Progression',
  'Cat & Coffee',
  'CLAUDE · Motion Loop',
  'THIS IS MATH',
  'CLAUDE · Graphic Reel',
  'ABYSSAL',
  'Scarf Bird',
  'CLAUDE · Six Chapters',
  'The Heat of 2026',
  'Full Circle',
  'Training Ground Spell Showcase',
  'I Make Things Move',
  'A Light Left On',
  'Murmuration',
  'Sahi Single-Screen Trading',
  'Before paying, take a clear look at the offer letter',
  '10 Illusions',
  'AI IN PUBLIC Motion Promo Reel',
];

export default videoBoard({ version: 'v0.1', systems, tasks });
