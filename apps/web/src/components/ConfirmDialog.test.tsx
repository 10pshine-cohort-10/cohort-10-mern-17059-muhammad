import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';

function DialogHarness() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open dialog
      </button>
      <button type="button">Outside</button>
      {open && (
        <ConfirmDialog
          title="Delete note?"
          description="This cannot be undone."
          confirmLabel="Delete"
          onCancel={() => {
            setOpen(false);
          }}
          onConfirm={() => {
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

describe('ConfirmDialog', () => {
  it('traps keyboard focus, closes on Escape, and restores focus', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);

    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog');
    const cancelButton = within(dialog).getByRole('button', { name: 'Cancel' });
    const confirmButton = within(dialog).getByRole('button', { name: 'Delete' });

    expect(cancelButton).toHaveFocus();

    await user.tab();
    expect(confirmButton).toHaveFocus();

    await user.tab();
    expect(cancelButton).toHaveFocus();

    await user.tab({ shift: true });
    expect(confirmButton).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('does not close on Escape while an action is loading', async () => {
    const onCancel = jest.fn();
    const user = userEvent.setup();

    render(
      <ConfirmDialog
        title="Delete note?"
        description="This cannot be undone."
        confirmLabel="Delete"
        loading
        onCancel={onCancel}
        onConfirm={jest.fn()}
      />,
    );

    await user.keyboard('{Escape}');

    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
