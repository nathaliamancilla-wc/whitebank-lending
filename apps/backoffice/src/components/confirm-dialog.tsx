'use client';

import { useRef } from 'react';
import { Button } from './ui/button';
import { Modal } from './ui/modal';

/**
 * An in-page confirm dialog for consequential actions (U1, add-booking design
 * D13). Not `window.confirm`: it can be styled, tested and automated. Cancel,
 * Escape and a click outside send nothing; focus starts on Cancel so Enter
 * never confirms by accident. Its only buttons are Cancel, then Confirm.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  busy?: boolean;
  /** The confirm button is red (a decline or rejection). */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal
      title={title}
      onCancel={onCancel}
      initialFocus={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
