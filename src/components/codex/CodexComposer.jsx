import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, Square } from 'lucide-react';

const EFFORTS = [
  ['low', '低'],
  ['medium', '中'],
  ['high', '高'],
  ['xhigh', '极高'],
];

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
          waiting ? '等待你的确认…' : running ? '运行中：回车插话，让它改方向' : '描述要改的东西，Enter 发送'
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
        <button type="button" className="cx-mini" onClick={onSettings}>
          {settings?.model || '模型'}
          <ChevronDown size={12} />
        </button>
        <button type="button" className="cx-mini" onClick={onSettings}>
          {EFFORTS.find(([id]) => id === settings?.effort)?.[1] || '中'}强度
        </button>
        <div className="cx-composer__spacer" />
        {running && (
          <button type="button" className="cx-send is-stop" onClick={onStop} title="停止">
            <Square size={13} />
          </button>
        )}
        {(!running || canSend) && (
          <button
            type="button"
            className={running ? 'cx-send is-steer' : 'cx-send'}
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
