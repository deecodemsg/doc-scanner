// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React, { Component, type ChangeEvent } from "react";
import { getInputEl, getSelectEl } from "./tools/common";
import { DwtUIOperations } from "./tools/dwtUIOperations";
import errorMessages from "./errorMessages";

interface Props {
  dwtUtil: DwtUIOperations;
  strFileNameWithoutExt?: string;
  scannedFileDetails?: (data: {
    fileName: string;
    filePath: string;
    base64?: string;
  }) => void;
}

interface State {
  strFileNameWithoutExt: string;
  strExtension: string;
  bAllPages: boolean;
  savedPath: string;
  saveErrorMessage: string;
  filenameErrorMessage: string;
  isSaving: boolean;
  saveStatusMessage: string;
}

interface SavedFile {
  name: string;
  path: string;
}

function isSavedFile(result: unknown): result is SavedFile {
  return (
    typeof result === "object" &&
    result !== null &&
    "name" in result &&
    typeof result.name === "string" &&
    "path" in result &&
    typeof result.path === "string"
  );
}

export default class DWTUploadAndSave extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      strFileNameWithoutExt: props.strFileNameWithoutExt || "WebTWAINImage",
      strExtension: "pdf",
      bAllPages: true,
      savedPath: "",
      saveErrorMessage: "",
      filenameErrorMessage: "",
      isSaving: false,
      saveStatusMessage: "",
    };
  }

  componentDidMount() {
    this.props.dwtUtil.setSaveButtonEnabled(false);
  }

  private handleUploadDoc = async () => {
    const {
      strFileNameWithoutExt,
      strExtension,
      bAllPages,
    } = this.state;
    this.setState({
      savedPath: "",
      saveErrorMessage: "",
      saveStatusMessage: "",
    });

    const filenameError = this.validateFileName(strFileNameWithoutExt);
    if (filenameError) {
      this.setState({ filenameErrorMessage: filenameError });
      return;
    }

    const scanner = getSelectEl("source")?.value.trim();
    if (!scanner || scanner === "Choose...") {
      this.showSaveError(errorMessages.scannerRequired);
      return;
    }

    if (!this.props.dwtUtil.hasImagesInBuffer()) {
      this.showSaveError(errorMessages.documentRequired);
      return;
    }

    const savePromise = this.props.dwtUtil.save(
      "local",
      strFileNameWithoutExt,
      strExtension,
      bAllPages.toString(),
    );
    if (!savePromise) {
      this.showSaveError(errorMessages.saveDialogUnavailable);
      return;
    }

    this.setState({ isSaving: true });
    try {
      const result = await savePromise;
      if (!result) {
        const message = errorMessages.saveCancelled;
        this.props.dwtUtil.showInfoMessage(message);
        return;
      }

      if (!isSavedFile(result)) {
        this.showSaveError(
          errorMessages.savedLocationUnconfirmed,
        );
        return;
      }

      this.setState({
        savedPath: result.path,
        saveStatusMessage: "Document saved successfully.",
      });
      this.props.scannedFileDetails?.({
        fileName: result.name,
        filePath: result.path,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : typeof error === "object" &&
                error !== null &&
                "message" in error &&
                typeof error.message === "string"
              ? error.message
              : errorMessages.saveFailed;
      this.showSaveError(message);
    } finally {
      this.setState({ isSaving: false });
    }
  };

  private validateFileName(fileName: string) {
    if (!fileName.trim()) {
      return errorMessages.fileNameRequired;
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(fileName)) {
      return errorMessages.invalidFileName;
    }
    return "";
  }

  private showSaveError(message: string) {
    this.setState({ saveErrorMessage: message });
    this.props.dwtUtil.showErrorMessage(message);
  }

  private handleImageExtensionChange(
    evt: ChangeEvent<HTMLSelectElement>
  ) {
    const strNewExtension = evt.target.value.toLowerCase();
    const currentPage = getInputEl("CurrentPage");
    const allPages = getInputEl("AllPages");

    let bAllPages = this.state.bAllPages;
    switch (strNewExtension) {
      case "pdf":
        bAllPages = true;
        break;
      case "tif":
      case "bmp":
      case "jpg":
      case "png":
        bAllPages = false;
        break;
    }

    this.setState({ strExtension: strNewExtension, bAllPages });

    const multiPageSupport =
      strNewExtension === "pdf" || strNewExtension === "tif";
    if (currentPage) currentPage.disabled = !multiPageSupport;
    if (allPages) allPages.disabled = !multiPageSupport;
  }

  render() {
    const {
      strFileNameWithoutExt,
      strExtension,
      savedPath,
      saveErrorMessage,
      isSaving,
      saveStatusMessage,
    } = this.state;

    return (
      <>
        <div
          id="divUpload"
          className="divinput mt30 ds-upload-heading"
        >
          <ul>
            <li>
              <div className="divType">Save &amp; Upload</div>
            </li>
          </ul>
        </div>
        <div className="divinput ds-save-panel">
          <div id="divSaveDetail">
            <div className="ds-save-form-grid">
              <div className="ds-save-field">
                <label htmlFor="fileName">Document Name</label>
                <input
                  id="fileName"
                  type="text"
                  className={`ds-save-file-name ${this.state.filenameErrorMessage ? "invalid" : ""}`}
                  value={strFileNameWithoutExt}
                  aria-invalid={Boolean(this.state.filenameErrorMessage)}
                  aria-describedby={
                    this.state.filenameErrorMessage ? "filename-error" : undefined
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "");
                    this.setState({
                      strFileNameWithoutExt: cleaned,
                      filenameErrorMessage: this.validateFileName(raw),
                    });
                  }}
                />
                {this.state.filenameErrorMessage && (
                  <p
                    id="filename-error"
                    className="filename-error"
                    role="alert"
                  >
                    {this.state.filenameErrorMessage}
                  </p>
                )}
              </div>
              <div className="ds-save-field">
                <label htmlFor="fileType">File Format</label>
                <select
                  size={1}
                  id="fileType"
                  className="ds-save-file-type"
                  value={strExtension}
                  onChange={(e) => this.handleImageExtensionChange(e)}
                >
                  <option value="pdf">.pdf</option>
                  <option value="tif">.tif</option>
                  <option value="jpg">.jpg</option>
                  <option value="png">.png</option>
                  <option value="bmp">.bmp</option>
                </select>
              </div>
            </div>
            <input type="text" id="txt_CustomInfo" hidden />
              <button
                  id="btnSave"
                  type="button"
                  className="ds-upload-file-button"
                  disabled={isSaving}
                  onClick={this.handleUploadDoc}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 15V4m0 0L8 8m4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {isSaving ? "Choose location..." : "Upload File"}
                </button>
                {saveErrorMessage && (
                  <div className="ds-save-feedback ds-save-error" role="alert">
                    {saveErrorMessage}
                  </div>
                )}
                {saveStatusMessage && (
                  <div className="ds-save-feedback ds-save-success" role="status">
                    {saveStatusMessage}
                  </div>
                )}
                <div className="ds-saved-folder" role="status">
                  <strong>Saved Folder Detail:</strong>
                  <div>
                    {savedPath || "Choose a location to see the saved path."}
                  </div>
                </div>
          </div>
          <div id="divUploadedFiles" hidden>
            <div id="resultWrap" />
          </div>
        </div>
      </>
    );
  }
}
