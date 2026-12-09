import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Plus, Square } from 'lucide-react';

const EFFORTS = [
  ['minimal', '极低'],
  ['low', '低'],
  ['medium', '中'],
  ['high', '高'],
  ['xhigh', '极高'],
];

const SANDBOX = {
  'read-only': '只读',
  'workspace-write': '可写',
  'danger-full-access': '完全访问',
};

/**
 * 底部输入。Enter 发送、Shift+Enter 换行；运行中右侧变成停止按钮，
 * 但输入框依旧可用——此时回车是「插话」（`turn/steer`），和 Codex 一样
 * 能在它干活的过程中改方向，而不是只能停下来重说。
 */
export default function CodexComposer({ models, settings, running, waiting, onSend, onStop, onSettings }) {
  const ref = useRef(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
  }, []);

  const canSend = Boolean(draft.trim()) && !waiting;
  const modelShort = (() => {
    const raw = String(settings?.model || '模型');
    /* 官方这里显示成「6.2 Sol」这种短名，把厂商前缀砍掉 */
    const tail = raw.split('/').pop().split(':').pop();
    return tail.length > 18 ? `${tail.slice(0, 17)}…` : tail;
  })();

  const submit = () => {
    const value = ref.current?.value || '';
    if (!value.trim() || waiting) return;
    ref.current.value = '';
    ref.current.style.height = 'auto';
    setDraft('');
    onSend(value, running);
  };

  return (
    <div className="cx-composer">
      <textarea
        ref={ref}
        className="cx-input"
        rows={1}
        placeholder={
          waiting ? '等待你的确认…' : running ? '运行中：回车插话，让它改方向' : '和 wetoken 一起工作'
        }
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
        onChange={(event) => {
          const node = event.currentTarget;
          node.style.height = 'auto';
          node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
          setDraft(node.value);
        }}
      />
      <div className="cx-composer__bar">
        {/* 官方底栏：左边「+ 权限」，右边「模型 强度」，最右发送 */}
        <button type="button" className="cx-mini" onClick={onSettings} title="权限与模型">
          <Plus size={13} />
          {SANDBOX[settings?.sandbox] || '完全访问'}
        </button>
        <div className="cx-composer__spacer" />
        <button type="button" className="cx-composer__model" onClick={onSettings}>
          {modelShort}
          <b>{EFFORTS.find(([id]) => id === settings?.effort)?.[1] || '中'}</b>
        </button>
        {running && (
          <button type="button" className="cx-send is-stop" onClick={onStop} title="停止">
            <Square size={13} />
          </button>
        )}
        {(!running || canSend) && (
          <button
            type="button"
            className={running ? 'cx-send is-steer' : 'cx-send'}
            disabled={!running && !canSend}
            onClick={submit}
            title={running ? '插话（不中断当前回合）' : '发送'}
          >
            <ArrowUp size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
