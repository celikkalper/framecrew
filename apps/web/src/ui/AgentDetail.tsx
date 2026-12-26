import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { suggestedAntigravityModel } from '../domain/antigravityModels';
import { loadAgentSettings, saveAgentSettings, type AgentModel, type AgentSettings, type Platform } from '../live/liveConnection';
import { getAgent, getDepartment } from '../domain/catalog';
import type { AgentState } from '../domain/officeState';
import type { AgentId } from '../domain/types';
import { t } from '../i18n/strings';
import { platformNames } from './ChannelTabs';
import { Actions, Empty, Hint, Panel, Status, Title } from './kit';
import { clock } from './text';

function AgentSettingsForm({ id, officePlatform }: { id: AgentId; officePlatform: Platform | null }) {
  const s = t();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setSettings(null); setFailed(false); setSaved(false);
    loadAgentSettings(id, officePlatform).then(setSettings).catch(() => setFailed(true));
  }, [id, officePlatform]);
  if (failed) return <Empty>{s.agentSettingsUnavailable}</Empty>;
  if (!settings) return null;
  const change = (patch: Partial<AgentSettings>) => { setSaved(false); setSettings({ ...settings, ...patch }); };
  const platform: Platform = settings.platform ?? 'claude';
  const models: AgentModel[] = settings.models ?? ['inherit', 'haiku', 'sonnet', 'opus'];
  const shortName: Record<AgentModel, string> = { inherit: s.agentModelSession, session: s.agentModelSession, haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus', flash: platform === 'antigravity' ? s.agentTierFast : 'Gemini Flash', pro: platform === 'antigravity' ? s.agentTierStrong : 'Gemini Pro', fast: s.agentCodexFast, strong: s.agentCodexStrong };
  const longName: Record<AgentModel, string> = { inherit: s.agentModelSession, session: s.agentTierSession, haiku: s.agentModelHaiku, sonnet: s.agentModelSonnet, opus: s.agentModelOpus, flash: platform === 'antigravity' ? s.agentTierFast : s.agentModelFlash, pro: platform === 'antigravity' ? s.agentTierStrong : s.agentModelPro, fast: s.agentCodexFast, strong: s.agentCodexStrong };
  return (
    <form className="mt-5 grid gap-3 border-t pt-4 text-[13px]" onSubmit={(event) => { event.preventDefault(); saveAgentSettings(id, settings).then(() => setSaved(true)).catch(() => setFailed(true)); }}>
      <h3 className="text-[15px] font-semibold">{s.agentSettings}</h3>
      <Hint className="mt-0">{s.agentSettingsHelp(platformNames[platform])}</Hint>
      {platform === 'antigravity' && <><Hint className="mt-0">{s.agentTierHint}</Hint><p className="font-medium">{s.agentTierSuggested(suggestedAntigravityModel(id))}</p></>}
      {platform === 'codex' && <Hint className="mt-0">{s.agentCodexHint}</Hint>}
      <label className="flex items-center justify-between gap-3">{s.agentEnabled}<Switch checked={settings.enabled} onCheckedChange={(on) => change({ enabled: on })} /></label>
      <label className="grid gap-1.5">{s.agentModel}
        <NativeSelect size="sm" value={settings.model} onChange={(event) => change({ model: event.target.value as AgentModel })}>
          {models.map((model) => (
            <NativeSelectOption key={model} value={model}>
              {model === 'inherit' ? `${s.agentModelInherit}${settings.defaultModel ? ` (${shortName[settings.defaultModel]})` : ''}` : longName[model]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5">{s.agentNotes}
        <Textarea rows={4} maxLength={2000} value={settings.notes} placeholder={s.agentNotesHint} onChange={(event) => change({ notes: event.target.value })} />
      </label>
      <Actions className="mt-0"><Button type="submit" variant="strong">{s.agentSave}</Button>{saved && <span role="status" className="text-muted-foreground">{s.agentSaved}</span>}</Actions>
    </form>
  );
}

export function AgentDetail({ id, state, live, officePlatform = null, onClose }: { id: AgentId; state: AgentState; live?: boolean; officePlatform?: Platform | null; onClose: () => void }) {
  const agent = getAgent(id);
  const department = getDepartment(agent.departmentId);
  const s = t();
  return (
    <Panel style={{ '--dept': department.color } as React.CSSProperties}>
      <div className="mb-3 flex items-center justify-between gap-2"><Button onClick={onClose}><ArrowLeft aria-hidden="true" />{s.backToOffice}</Button><Status status={state.status} /></div>
      <Title className="text-[22px]">{agent.name}</Title>
      <p className="mt-1.5 flex items-center gap-2 text-[13px] text-muted-foreground"><i aria-hidden="true" className="size-2 flex-none rounded-full bg-dept" />{department.name}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border bg-cell px-3 py-2.5 text-[13px] leading-snug [&_dt]:text-xs [&_dt]:text-muted-foreground">
        <div><dt>{s.delivers}</dt><dd>{agent.delivers}</dd></div>
        <div><dt>{s.tool}</dt><dd>{agent.tools.join(', ')}</dd></div>
      </dl>
      <h3 className="mt-4 mb-2 text-[15px] font-semibold">{s.runs}</h3>
      {state.runs.length === 0 && (
        <Empty>{id === 'nicheResearcher' ? s.nicheIdle : s.notYet}</Empty>
      )}
      <ol className="grid gap-2 text-[13px]">
        {[...state.runs].reverse().map((run) => (
          <li key={run.startedAt} className="rounded-lg border bg-cell px-3 py-2.5">
            <strong className="font-semibold">{run.task}</strong> <time className="float-right text-xs text-muted-foreground tabular-nums">{clock(run.startedAt)}</time>
            {run.notes.length > 0 && <ul className="mt-1.5 ml-4.5 list-disc text-muted-foreground">{run.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
            {run.output && <p className={cn('mt-2 border-t pt-2', run.verdict && 'font-semibold', run.verdict === 'fix' && 'text-danger', run.verdict === 'pass' && 'text-pass')}>{run.output}</p>}
          </li>
        ))}
      </ol>
      {live && <AgentSettingsForm id={id} officePlatform={officePlatform} />}
    </Panel>
  );
}
