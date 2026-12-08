// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../styles.d.ts" />
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import "./ConfirmBackDialog.css";

interface Props {
  open: boolean;
  onCancel: () => void;
  onContinue: () => void;
}

export default function ConfirmBackDialog({ open, onCancel, onContinue }: Props) {
  return (
    <Dialog open={open} onClose={onCancel} aria-labelledby="confirm-back-title"
      aria-describedby="confirm-back-description" maxWidth={false} fullWidth
      className="ds-back-dialog">
      <DialogTitle id="confirm-back-title" className="ds-back-dialog-title">Loss of Data</DialogTitle>
      <DialogContent className="ds-back-dialog-content">
        <div id="confirm-back-description">All your un-submitted data will be lost if you continue.</div>
      </DialogContent>
      <DialogActions className="ds-back-dialog-actions">
        <Button onClick={onCancel} variant="outlined" className="ds-back-dialog-button ds-back-dialog-cancel">CANCEL</Button>
        <Button onClick={onContinue} variant="contained" className="ds-back-dialog-button ds-back-dialog-continue">CONTINUE</Button>
      </DialogActions>
    </Dialog>
  );
}
