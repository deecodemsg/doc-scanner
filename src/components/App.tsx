// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React, { Component } from "react";
import DWTEditBar from "./DWTEditBar";
import DWTScan from "./DWTScan";
import DWTUploadAndSave from "./DWTUploadAndSave";
import OutputMessage from "./OutputMessage";
import ConfirmBackDialog from "./ConfirmBackDialog";
import { DwtUIOperations } from "./tools/dwtUIOperations";
import {
  DWTEnvironment,
  environment as defaultEnvironment,
} from "../environments/environment";
import { Helmet } from "react-helmet";

export interface DWTAppProps {
  /**
   * Override environment config (e.g. custom productKey, resourcesPath, uploadTargetURL).
   * Merges with defaults; any provided keys take precedence.
   */
  config?: Partial<DWTEnvironment["Dynamsoft"]>;
  /** Custom CSS class on the root wrapper element */
  className?: string;
  /** Show the logo header (default: true) */
  showHeader?: boolean;
  strFileNameWithoutExt?: string;
  scannedFileDetails?: (data: {
    fileName: string;
    fileAddress: string;
  }) => void;
}

const containerId = "dwtcontrolContainer";

interface DWTAppState {
  serviceState: "checking" | "ready" | "error";
  isBackDialogOpen: boolean;
  scannerResetToken: number;
}

export default class DWTApp extends Component<DWTAppProps, DWTAppState> {
  private dwtUtil: DwtUIOperations;
  private isComponentMounted = false;

  state: DWTAppState = {
    serviceState: "checking",
    isBackDialogOpen: false,
    scannerResetToken: 0,
  };

  static defaultProps: DWTAppProps = {
    showHeader: true,
  };

  constructor(props: DWTAppProps) {
    super(props);

    // Merge caller-supplied config with defaults so the component can be
    // dropped into a host app with a different product key / upload target.
    if (props.config) {
      Object.assign(defaultEnvironment.Dynamsoft, props.config);
    }

    this.dwtUtil = new DwtUIOperations(containerId);
  }

  componentDidMount() {
    this.isComponentMounted = true;
    this.checkDwtService();
  }

  componentWillUnmount() {
    this.isComponentMounted = false;
    this.dwtUtil.destroy();
  }

  private checkDwtService = () => {
    this.setState({ serviceState: "checking" });
    this.dwtUtil.onPageInit((ready) => {
      if (!this.isComponentMounted) return;
      this.setState({
        serviceState: ready ? "ready" : "error",
      });
    });
  };

  private handleBackClick = () => {
    this.setState({ isBackDialogOpen: true });
  };

  private handleCancelBack = () => {
    this.setState({ isBackDialogOpen: false });
  };

  private handleConfirmBack = () => {
    this.setState({ isBackDialogOpen: false });
    window.history.back();
  };

  private handleScannerChange = () => {
    this.setState((state) => ({
      scannerResetToken: state.scannerResetToken + 1,
    }));
  };

  private handleSaveToLocal(res?: { fileName: string; filePath: string }) {
    const { scannedFileDetails } = this.props;
    if (scannedFileDetails && res) {
      scannedFileDetails({ fileName: res.fileName, fileAddress: res.filePath });
    }
  }

  render() {
    const {
      className,
      showHeader,
      strFileNameWithoutExt,
    } = this.props;
    const { serviceState } = this.state;
    const serviceReady = serviceState === "ready";
    const HOST = defaultEnvironment.Dynamsoft.host;

    return (
      <div className={className}>
        <Helmet>
          <link
            rel="stylesheet"
            href={HOST+'/assets/Styles/style.css'}
          />
          <link
            rel="stylesheet"
            href={HOST+'/assets/Styles/fonts.css'}
          />
        </Helmet>
        {showHeader && (
          <>
            <div className="ds-dwt-logo">
              <img
                src={HOST+'/assets/Images/logo.png'}
                alt="Dynamsoft Logo"
              />
            </div>
            <div className="ds-dwt-content ds-dwt-center">
              <div className="ds-dwt-header">
                <button
                  type="button"
                  aria-label="Go back"
                  title="Go back"
                  onClick={this.handleBackClick}
                  className="ds-back-button"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M19 12H5m0 0 7 7m-7-7 7-7"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <h1>Document Scanner</h1>
              </div>
            </div>
          </>
        )}
        <ConfirmBackDialog open={this.state.isBackDialogOpen} onCancel={this.handleCancelBack} onContinue={this.handleConfirmBack} />
        <div className="ds-dwt-content ds-dwt-center">
          <div
            aria-disabled={!serviceReady}
            aria-busy={serviceState === "checking"}
            inert={!serviceReady}
            className={serviceReady ? "ds-service-ready" : "ds-service-unavailable"}
          >
            <div id="DWTcontainerTop">
              <DWTEditBar dwtUtil={this.dwtUtil} />
              <div id={containerId} />
            </div>
            <div id="ScanWrapper">
              <DWTScan
                dwtUtil={this.dwtUtil}
                onScannerChange={this.handleScannerChange}
              />
              <DWTUploadAndSave
                key={this.state.scannerResetToken}
                dwtUtil={this.dwtUtil}
                strFileNameWithoutExt={strFileNameWithoutExt || undefined}
                scannedFileDetails={(res) => this.handleSaveToLocal(res)}
              />
            </div>
          </div>
          <OutputMessage />
        </div>
      </div>
    );
  }
}
