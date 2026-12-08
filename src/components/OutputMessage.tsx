// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React, { Component } from "react";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import DWTMessageContainer from "./DWTMessageContainer";

function removeActionLabel(message: string) {
  return message.replace(/^\s*(?:Save Image|Scan|Upload|Loaded image):\s*/i, "").trim();
}

interface OutputMessageState {
  open: boolean;
  message: string;
  severity: "error" | "info" | "success" | "warning";
}

interface OutputMessageProps {
  onDismiss?: () => void;
}

export default class OutputMessage extends Component<
  OutputMessageProps,
  OutputMessageState
> {
  private messageObserver?: MutationObserver;
  private previousMessage = "";
  private previousHtml = "";

  state: OutputMessageState = {
    open: false,
    message: "",
    severity: "info",
  };

  componentDidMount() {
    const messageElement = document.getElementById("DWTemessage");
    if (!messageElement) return;

    this.previousMessage = messageElement.innerText ?? messageElement.textContent ?? "";
    this.previousHtml = messageElement.innerHTML;
    const initialMessage = removeActionLabel(this.previousMessage);
    if (initialMessage) {
      this.setState({
        open: true,
        message: initialMessage,
        severity: this.getSeverity(this.previousHtml, initialMessage),
      });
    }

    this.messageObserver = new MutationObserver(() => {
      const currentMessage = messageElement.innerText ?? messageElement.textContent ?? "";
      const currentHtml = messageElement.innerHTML;
      const newMessage = currentMessage.startsWith(this.previousMessage)
        ? currentMessage.slice(this.previousMessage.length)
        : currentMessage;
      const newHtml = currentHtml.startsWith(this.previousHtml)
        ? currentHtml.slice(this.previousHtml.length)
        : currentHtml;
      this.previousMessage = currentMessage;
      this.previousHtml = currentHtml;
      const userMessage = removeActionLabel(newMessage);

      if (userMessage) {
        this.setState({
          open: true,
          message: userMessage,
          severity: this.getSeverity(newHtml, userMessage),
        });
      }
    });
    this.messageObserver.observe(messageElement, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  private getSeverity(
    html: string,
    message: string,
  ): OutputMessageState["severity"] {
    const severityPattern =
      /data-severity=["'](error|info|success|warning)["']/gi;
    let match: RegExpExecArray | null;
    let severity: OutputMessageState["severity"] | undefined;
    while ((match = severityPattern.exec(html)) !== null) {
      severity = match[1].toLowerCase() as OutputMessageState["severity"];
    }

    if (severity) return severity;
    if (html.includes("#cE5E04")) return "error";
    if (/\b(success|successful|saved successfully|uploaded successfully)\b/i.test(message)) {
      return "success";
    }
    if (/\b(warning|please scan or import)\b/i.test(message)) {
      return "warning";
    }

    return /\b(error|failed|failure|unavailable|unable|not available|not found)\b/i.test(
      message,
    )
      ? "error"
      : "info";
  }

  componentWillUnmount() {
    this.messageObserver?.disconnect();
  }

  private handleClose = () => {
    const isError = this.state.severity === "error";
    this.setState({ open: false });
    if (isError) this.props.onDismiss?.();
  };

  render() {
    const { open, message, severity } = this.state;

    return (
      <>
        <DWTMessageContainer />
        <Snackbar
          open={open}
          autoHideDuration={severity === "error" ? null : 6000}
          onClose={this.handleClose}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        >
          <Alert
            onClose={this.handleClose}
            severity={severity}
            variant="filled"
            className={`ds-output-alert ds-output-alert-${severity}`}
          >
            {message}
          </Alert>
        </Snackbar>
      </>
    );
  }
}
