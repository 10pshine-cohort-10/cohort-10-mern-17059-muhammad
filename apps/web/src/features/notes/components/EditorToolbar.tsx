import type { ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';

interface EditorToolbarProps {
  editor: Editor;
}

interface ToolbarButtonProps {
  children: ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}

const buttonBaseClassName =
  'rounded-md px-2.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-40';

function ToolbarButton({
  children,
  disabled = false,
  label,
  onClick,
  pressed,
}: ToolbarButtonProps) {
  const stateClassName =
    pressed === true
      ? 'bg-sky-100 text-sky-900'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900';

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`${buttonBaseClassName} ${stateClassName}`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />;
}

export function EditorToolbar({ editor }: EditorToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      strike: current.isActive('strike'),
      code: current.isActive('code'),
      heading1: current.isActive('heading', { level: 1 }),
      heading2: current.isActive('heading', { level: 2 }),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      codeBlock: current.isActive('codeBlock'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50/80 px-3 py-2"
    >
      <ToolbarButton
        label="Undo"
        disabled={!state.canUndo}
        onClick={() => {
          editor.chain().focus().undo().run();
        }}
      >
        Undo
      </ToolbarButton>
      <ToolbarButton
        label="Redo"
        disabled={!state.canRedo}
        onClick={() => {
          editor.chain().focus().redo().run();
        }}
      >
        Redo
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        label="Bold"
        pressed={state.bold}
        onClick={() => {
          editor.chain().focus().toggleBold().run();
        }}
      >
        <span className="font-bold">B</span>
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        pressed={state.italic}
        onClick={() => {
          editor.chain().focus().toggleItalic().run();
        }}
      >
        <span className="italic">I</span>
      </ToolbarButton>
      <ToolbarButton
        label="Strikethrough"
        pressed={state.strike}
        onClick={() => {
          editor.chain().focus().toggleStrike().run();
        }}
      >
        <span className="line-through">S</span>
      </ToolbarButton>
      <ToolbarButton
        label="Inline code"
        pressed={state.code}
        onClick={() => {
          editor.chain().focus().toggleCode().run();
        }}
      >
        Code
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        label="Heading 1"
        pressed={state.heading1}
        onClick={() => {
          editor.chain().focus().toggleHeading({ level: 1 }).run();
        }}
      >
        H1
      </ToolbarButton>
      <ToolbarButton
        label="Heading 2"
        pressed={state.heading2}
        onClick={() => {
          editor.chain().focus().toggleHeading({ level: 2 }).run();
        }}
      >
        H2
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        label="Bullet list"
        pressed={state.bulletList}
        onClick={() => {
          editor.chain().focus().toggleBulletList().run();
        }}
      >
        Bullets
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        pressed={state.orderedList}
        onClick={() => {
          editor.chain().focus().toggleOrderedList().run();
        }}
      >
        1. List
      </ToolbarButton>
      <ToolbarButton
        label="Quote"
        pressed={state.blockquote}
        onClick={() => {
          editor.chain().focus().toggleBlockquote().run();
        }}
      >
        Quote
      </ToolbarButton>
      <ToolbarButton
        label="Code block"
        pressed={state.codeBlock}
        onClick={() => {
          editor.chain().focus().toggleCodeBlock().run();
        }}
      >
        Code block
      </ToolbarButton>
    </div>
  );
}
