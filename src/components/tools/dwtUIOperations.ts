// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare let Dynamsoft: any;

import type { WebTwain } from "dwt/dist/types/WebTwain";
import type {
  ThumbnailViewer,
  ThumbnailViewerSettings,
  ViewMode,
} from "dwt/dist/types/WebTwain.Viewer";
import { environment as defaultEnvironment } from "../../environments/environment";
import errorMessages from "../errorMessages";

import {
  browserInfo,
  elAddClass,
  elHide,
  elRemoveClass,
  getEl,
  getInputEl,
  getSelectEl,
} from "./common";

import { Subscription } from "rxjs";
import {
  DwtService,
  type Device
} from "./dwtService";

const _arrMessages: string[] = []; // Store the temp string for display
let _iLeft: number, _iTop: number, _iRight: number, _iBottom: number; //These variables are used to remember the selected area
const HOST = defaultEnvironment.Dynamsoft.host;

interface SelectionRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class DwtUIOperations {
  protected dwtService: DwtService;
  protected dwtObject?: WebTwain;
  protected thumbnail?: ThumbnailViewer;
  protected bufferSubscription?: Subscription;
  protected generalSubscription?: Subscription;
  protected containerId: string;
  protected editorShown = false;

  constructor(containerId: string) {
    this.containerId = containerId;
    this.dwtService = new DwtService(containerId);
  }
  public getContainerId(): string {

    return this.containerId;
  }
  onPageInit(onStatusChange: (ready: boolean, message?: string) => void) {
    initiateInputs();
    hideLoadImageForLinux();
    initStyle();

    // bind events
    this.bufferSubscription = this.dwtService.bufferSubject.subscribe(
      (bufferStatus) => {
        switch (bufferStatus) {
          case "empty":
            console.log("There is no image in the buffer.");
            break;
          case "changed":
            break;
          default:
            break;
        }
      }
    );

    // subscribe dwtService event
    this.generalSubscription = this.dwtService.generalSubject.subscribe(
      (input) => {
        if (input && input.type) {
          switch (input.type) {
            case "uploadError":
              this._handleUploadError(input);
              break;
            default:
              break;
          }
        }
      }
    );

    const jsVersion = String(Dynamsoft.DWT.JSVersion || "").trim();
    const normalizeVersion = (version: string) => version.replace(/\s+/g, "");
    const getServiceVersion = () =>
      String(
        (browserInfo.bWin
          ? Dynamsoft.DWT.ServerVersionInfo
          : browserInfo.bMac
            ? Dynamsoft.DWT.ServerMacVersionInfo
            : Dynamsoft.DWT.ServerLinuxVersionInfo) || "",
      ).trim();
    const reportError = (message: string) => {
      onStatusChange(false, message);
      checkErrorStringWithErrorCode(-1, message);
    };
   if (!defaultEnvironment.Dynamsoft.dwtProductKey.trim()) {
      this.showErrorMessage(
        errorMessages.licenseUnverified,
      );
    }
    this.dwtService.init(
      (dwtObject: WebTwain) => {
        if (!dwtObject) {
          reportError(
            dwtObject?.ErrorString ||
              errorMessages.serviceInitializationFailed,
          );
          return;
        }

        const serviceVersion = getServiceVersion();
        if (
          !serviceVersion ||
          normalizeVersion(serviceVersion) !== normalizeVersion(jsVersion)
        ) {
          reportError(
            serviceVersion
              ? errorMessages.serviceVersionMismatch(serviceVersion, jsVersion)
              : errorMessages.serviceVersionUnverified(jsVersion),
          );
          return;
        }

        this.dwtObject = dwtObject;
        this.bindViewer();
        this.dwtService
          .getDevices()
          .then((devices) => {
            const availableDevices = devices.filter(
              (device) =>
                !device.name
                  .trim()
                  .toLowerCase()
                  .includes("twain2 freeimage software scanner") &&
                !device.label
                  .trim()
                  .toLowerCase()
                  .includes("twain2 freeimage software scanner"),
            );
            const bNoDevices = devices.length === 0;
            this._initedDynamicWebTWAIN(dwtObject, bNoDevices);
            this._initDevices(availableDevices);

            if (bNoDevices) {
              reportError(
                errorMessages.scannerNotFound,
              );
              return;
            }

            if (availableDevices.length === 0) {
              this.setScanButtonEnabled(false);
            }

            onStatusChange(true);
          })
          .catch((error) => {
            reportError(
              errorMessages.deviceDiscoveryFailed(error?.message || String(error)),
            );
          });
      },
      (error: unknown) => {
        const errorObject =
          typeof error === "object" && error !== null
            ? (error as { code?: unknown; message?: unknown })
            : undefined;
        const detail =
          typeof error === "string"
            ? error
            : typeof errorObject?.message === "string"
              ? errorObject.message
              : "";

        if (/product key.*not for version/i.test(detail)) {
          reportError(detail);
          return;
        }

        if (/license string.*invalid/i.test(detail)) {
          reportError(
            errorMessages.licenseUnverified,
          );
          return;
        }

        if (
          errorObject?.code === -2808 ||
          /24-hour Temporary license expired/i.test(detail)
        ) {
          reportError(
            errorMessages.serviceLicenseExpired,
          );
          return;
        }
        if (errorObject?.code === -2800) {
          reportError(
            errorMessages.serviceInstallationMissing,
          );
          return;
        }

          reportError(
          errorMessages.scannerServiceUnavailable,
        );
      },
    );
  }

  destroy() {
    this.unBindViewer();
    this.generalSubscription?.unsubscribe();
    this.bufferSubscription?.unsubscribe();
    this.dwtService.destroy();
  }

  // Viewer
  bindViewer() {
    if (!this.dwtObject) return;

    this.dwtObject.Viewer.bind(
      document.getElementById(this.containerId) as HTMLDivElement
    );
    this.dwtObject.Viewer.pageMargin = 10;
    this.updateViewer();

    if (this.thumbnail) {
      this.dwtObject.Viewer.off("imageRightClick");
      this.dwtObject.Viewer.cursor = "crosshair";
      this.dwtObject.Viewer.showPageNumber = true;
      this.thumbnail.updateViewMode({ columns: 1, rows: 3 } as ViewMode);
      this.thumbnail.on("click", () => {
        this.handleOnMouseClick();
      });
      this.thumbnail.on("dragdone", () => {
        this.handleOnIndexChangeDragDropDone();
      });
      this.thumbnail.on("keydown", () => {
        this.handleOnKeyDown();
      });
      this.dwtObject?.Viewer.on("wheel", () => {
        this.handleOnMouseWheel();
      }); //H5 only
    } else {
      console.log(this.dwtObject?.ErrorString);
    }
  }

  unBindViewer() {
    if (this.dwtObject?.Viewer.unbind()) {
      const container = document.getElementById(
        this.containerId
      ) as HTMLDivElement;
      while (container.firstChild) {
        if (container.lastChild) {
          container.removeChild(container.lastChild);
        }
      }
      return true;
    } else {
      checkErrorStringWithErrorCode(-1, this.dwtObject?.ErrorString as string);
      return false;
    }
  }

  updateViewer() {
    if (this.dwtObject) {
      this.thumbnail = this.dwtObject?.Viewer.createThumbnailViewer({
        size: "25%",
      } as ThumbnailViewerSettings);
      this.dwtObject.Viewer.width = "100%";
      this.dwtObject.Viewer.height = "100%";
      this.dwtObject.Viewer.show();

      if (this.thumbnail) {
        this.thumbnail.placeholderBackground = "#D1D1D1";
        this.thumbnail.show();
      }
      return true;
    }

    return false;
  }

  checkIfImagesInBuffer() {
    if (!this.hasImagesInBuffer()) {
      appendMessage(
        `<span data-severity='warning'><strong>${errorMessages.documentRequired}</strong></span><br />`,
      );
      return false;
    } else return true;
  }

  hasImagesInBuffer() {
    return (this.dwtObject?.HowManyImagesInBuffer ?? 0) > 0;
  }

  showErrorMessage(message: string) {
    checkErrorStringWithErrorCode(-1, message);
  }

  showInfoMessage(message: string) {
    appendMessage(
      "<span data-severity='info'><strong>" + message + "</strong></span><br />",
    );
  }

  //----------------
  // Edit Image
  //----------------
  onclickShowImageEditor() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }
    const imageEditor = this.dwtObject?.Viewer.createImageEditor();
    imageEditor?.show();
    this.editorShown = true;
  }

  // Rotate Left
  onclickRotateLeft() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }
    this.dwtObject?.RotateLeft(this.dwtObject?.CurrentImageIndexInBuffer);
    appendStrongMessage("Rotate left: ");
    if (this._checkErrorString()) {
      return;
    }
  }

  // Crop
  onclickCrop() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }
    if (_iLeft != 0 || _iTop != 0 || _iRight != 0 || _iBottom != 0) {
      this.dwtObject?.Crop(
        this.dwtObject?.CurrentImageIndexInBuffer,
        _iLeft,
        _iTop,
        _iRight,
        _iBottom
      );
      _iLeft = 0;
      _iTop = 0;
      _iRight = 0;
      _iBottom = 0;
      enableButtonForCrop(false);

      if (this.dwtObject?.isUsingActiveX()) {
        const axDWTObject = this.dwtObject as WebTwain & {
          SetSelectedImageArea(
            index: number,
            left: number,
            top: number,
            right: number,
            bottom: number
          ): void;
        };
        axDWTObject.SetSelectedImageArea(
          this.dwtObject.CurrentImageIndexInBuffer,
          0,
          0,
          0,
          0
        );
      }

      appendStrongMessage("Crop: ");
      if (this._checkErrorString()) {
        return;
      }
      return;
    } else {
      appendMessage(
        `<strong>Crop: </strong>${errorMessages.cropAreaRequired}<br />`
      );
    }
  }

  // Select Area
  onclickSelect() {
    this.handAndSelectSelected(false);

    if (this.dwtObject) {
      this.dwtObject.Viewer.cursor = "crosshair";
    }
  }

  handAndSelectSelected(bHandSelected: boolean) {
    const btnSelect = getEl("btnSelect");
    const btnSelect_selected = getEl("btnSelect_selected");
    const panTool = getEl("btnPanTool");
    const selectTool = getEl("btnSelectTool");
    panTool?.classList.toggle("is-selected", bHandSelected);
    panTool?.setAttribute("aria-pressed", String(bHandSelected));
    selectTool?.classList.toggle("is-selected", !bHandSelected);
    selectTool?.setAttribute("aria-pressed", String(!bHandSelected));
    if (bHandSelected) {
      if (btnSelect) btnSelect.style.display = "";
      if (btnSelect_selected) btnSelect_selected.style.display = "none";
    } else {
      if (btnSelect) btnSelect.style.display = "none";
      if (btnSelect_selected) btnSelect_selected.style.display = "";
    }
  }

  // Zoom Out
  onclickZoomOut() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }

    const zoom = Math.round(this.dwtObject.Viewer.zoom * 100);
    if (zoom <= 2) return;

    const zoomOutStep = 5;
    this.dwtObject.Viewer.zoom =
      (this.dwtObject?.Viewer.zoom * 100 - zoomOutStep) / 100.0;
    this.updateZoomInfo();
    this._enableButtonForZoomInAndOut();
  }

  // Zoom In
  onclickZoomIn() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }

    const zoom = Math.round(this.dwtObject.Viewer.zoom * 100);
    if (zoom >= 6500) return;

    const zoomInStep = 5;
    this.dwtObject.Viewer.zoom =
      (this.dwtObject?.Viewer.zoom * 100 + zoomInStep) / 100.0;
    this.updateZoomInfo();
    this._enableButtonForZoomInAndOut();
  }

  // show original size
  onclickOrigSize() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }

    const btnOrigSize = getEl("btnOrigSize");
    if (btnOrigSize) btnOrigSize.style.display = "none";
    const btnFitWindow = getEl("btnFitWindow");
    if (btnFitWindow) btnFitWindow.style.display = "";
    const zoomActionLabel = getEl("zoomActionLabel");
    if (zoomActionLabel) zoomActionLabel.textContent = "Fit to window";

    this.dwtObject.Viewer.zoom = 1;
    this.updateZoomInfo();
    this._enableButtonForZoomInAndOut();
  }

  // show fit window size
  onclickFitWindow() {
    if (!this.dwtObject || !this.checkIfImagesInBuffer()) {
      return;
    }

    const btnOrigSize = getEl("btnOrigSize");
    if (btnOrigSize) btnOrigSize.style.display = "";
    const btnFitWindow = getEl("btnFitWindow");
    if (btnFitWindow) btnFitWindow.style.display = "none";
    const zoomActionLabel = getEl("zoomActionLabel");
    if (zoomActionLabel) zoomActionLabel.textContent = "Actual size";

    this.dwtObject?.Viewer.fitWindow();
    this.updateZoomInfo();
    this._enableButtonForZoomInAndOut();
  }

  // click hand button
  onclickHandButton() {
    if (!this.dwtObject) {
      return;
    }

    this.handAndSelectSelected(true);
    this.dwtObject.Viewer.cursor = "pointer";
  }

  // show no scanners tips
  showNoScanners() {
    const divNoScanners = getEl("divNoScanners");
    if (divNoScanners) {
      divNoScanners.style.visibility = "visible";
      const divResolution = getEl("Resolution");
      if (divResolution) {
        divResolution.style.visibility = "hidden";
      }
    }
  }

  // close no scanners tips
  hideNoScanners() {
    const divNoScanners = getEl("divNoScanners");
    if (divNoScanners) {
      divNoScanners.style.visibility = "hidden";
      const divResolution = getEl("Resolution");
      if (divResolution) {
        divResolution.style.visibility = "visible";
      }
    }
  }
  // Custom Added: Durgesh
  // async saveLocallyPathStored(
  //   { name, path }: { name: string; path: string },
  //   {
  //     selectedIndices,
  //     enumImageType,
  //   }: { selectedIndices: number[]; enumImageType: any },
  // ): Promise<void> {
  //   try {
  //     const STORAGE_KEY = "SCANNED_LOCAL_PATH";

  //     const folders: Array<{
  //       name: string;
  //       path: string;
  //       lastAccessed: string;
  //       base64?: string;
  //     }> = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");

  //     const index = folders.findIndex((f) => f.name === name);

  //     if (index !== -1) {
  //       folders[index].lastAccessed = new Date().toISOString();
  //     } else {
  //       const base64 = await this.dwtService.getBase64(
  //         selectedIndices,
  //         enumImageType,
  //       );
  //       folders.push({
  //         name,
  //         path,
  //         lastAccessed: new Date().toISOString(),
  //         base64,
  //       });
  //     }

  //     localStorage.setItem(STORAGE_KEY, JSON.stringify(folders));
  //   } catch (error) {
  //     console.error("DWT Conversion Error:", error);
  //   }
  // }

  // save image OR upload
  save(
    saveType: string,
    strFileNameWithoutExt: string,
    strExtension: string,
    strAllPages: string,
    folderLocation?: string,
  ) {
    // DWTUploadAndSave validates and displays the missing-document message.
    // Keep this guard silent to avoid appending the same message a second time.
    if (!this.dwtObject || !this.hasImagesInBuffer()) {
      return;
    }

    const bUpload = saveType == "server";
    const bSaveToFile = saveType == "local";

    let enumImageType = getImageType(strExtension);

    const selectedIndices: number[] = [];

    if (strAllPages == "true") {
      const count = this.dwtObject?.HowManyImagesInBuffer;
      let i;
      for (i = 0; i < count; i++) {
        selectedIndices.push(i);
      }
    } else {
      const cIndex = this.dwtObject?.CurrentImageIndexInBuffer;
      selectedIndices.push(cIndex);
    }

    // const checkPDFReader = this.dwtObject?.Addon.PDF.SetReaderOptions({
    //   convertMode: Dynamsoft.DWT.EnumDWT_ConvertMode.CM_RENDERALL,
    //   renderOptions: {
    //     resolution: resolution
    //   }
    // });

    if (bUpload) {
      appendStrongMessage("Upload: ");

      const txt_CustomInfo = getInputEl("txt_CustomInfo") as HTMLInputElement;
      const customeInfo = txt_CustomInfo.value || null;

      return this.dwtService
        .uploadToServer(
          selectedIndices,
          enumImageType,
          strFileNameWithoutExt,
          customeInfo,
          folderLocation
        )
        .then(
          (res) => {
            checkErrorStringWithErrorCode(0, "Document uploaded successfully.");
            return res;
          },
          (error) => {
            if (typeof error === "string") {
              return checkErrorStringWithErrorCode(-1, error);
            } else {
              addMessage(error);
            }
          }
        );
    } else if (bSaveToFile) {
      // Convert to base64 to forward to the parent component for api if required.
      // const base64 = await this.dwtService.getBase64(
      //               selectedIndices,
      //               enumImageType,
      //             );
      if (enumImageType == Dynamsoft.DWT.EnumDWT_ImageType.IT_TIF) {
        if (selectedIndices.length > 1) {
          enumImageType = Dynamsoft.DWT.EnumDWT_ImageType.IT_MULTIPAGE_TIF;
        }
      } else if (enumImageType == Dynamsoft.DWT.EnumDWT_ImageType.IT_PDF) {
        if (selectedIndices.length > 1) {
          enumImageType = Dynamsoft.DWT.EnumDWT_ImageType.IT_MULTIPAGE_PDF;
        }
      }

      return this.dwtService
        .saveLocally(
          selectedIndices,
          enumImageType,
          strFileNameWithoutExt,
          true
        )
        .then(
          async (res) => {
            checkErrorStringWithErrorCode(0, "Document saved successfully.");
            return { ...res };
          },
          (error) => {
            if (
              typeof error === "string" &&
              error === "User cancelled the operation."
            ) {
              return undefined;
            }
            return Promise.reject(error);
          },
        );
    }
  }

  // acquire image
  acquireImage(deviceName: string, scanOptions: unknown) {
    this.dwtService
      .selectADevice(deviceName)
      .then(() => {
        return this.dwtService.acquire(scanOptions);
      })
      .then(
        () => {
          checkErrorStringWithErrorCode(0, "Document scanned successfully.");
        },
        (err) => {
          const detail =
            typeof err === "string"
              ? err
              : err?.message || "";
          const message =
            /user cancelled the operation|imaging device.*not found|device.*not found/i.test(
              detail,
            )
              ? errorMessages.scanScannerUnavailable
              : /webcam capture failed|camera access.*denied|permission.*camera/i.test(
                    detail,
                  )
                ? errorMessages.scanCameraUnavailable
              : detail || errorMessages.scanFailed;
          checkErrorStringWithErrorCode(-1, message);
        },
      );
  }

  // load image
  loadImage() {
    appendStrongMessage("Loaded image: ");

    this.dwtService.load().then(
      () => {
        this._checkErrorString();

        const divLoadAndDownload = getEl("divLoadAndDownload");
        if (divLoadAndDownload)
          divLoadAndDownload.parentNode?.removeChild(divLoadAndDownload);

        this._setCanvasBackground();
      },
      (errObj) => {
        checkErrorStringWithErrorCode(errObj.code, errObj.message);
        this._setCanvasBackground();
      }
    );
  }

  // device changed
  handleDeviceChanged(deviceName: string) {
    this.setSaveButtonEnabled(false);
    this.setScanButtonEnabled(false);

    if (
      (this.dwtObject?.HowManyImagesInBuffer ?? 0) > 0 &&
      !this.dwtObject?.RemoveAllImages()
    ) {
      checkErrorStringWithErrorCode(
        -1,
        errorMessages.previousScanRemovalFailed,
      );
      return;
    }
    handleOnImageAreaDeselected();
    this.updatePageInfo();
    this._setCanvasBackground();

    if (deviceName === "" || deviceName === "Choose...") {
      return;
    }

    this.dwtService.selectADevice(deviceName).then(
      (done) => {
        if (!done) {
          checkErrorStringWithErrorCode(-1, errorMessages.deviceSelectionFailed);
          return;
        }

        const source = getSelectEl("source");
        if (source && source.value !== deviceName) return;

        this.setSaveButtonEnabled(true);
        this.setScanButtonEnabled(true);

        const showUI = getInputEl("ShowUI");
        const twainsource = getSelectEl("source") as HTMLSelectElement;
        if (showUI) {
          const cIndex = twainsource.selectedIndex;
          if (cIndex >= 0) {
            const option = twainsource.options[cIndex];
            if (option.value.indexOf("WIA-") == 0) {
              showUI.disabled = true;
              showUI.checked = false;
            } else showUI.disabled = false;
          }
        }
      },
      (error) => {
        if (typeof error === "string") {
          checkErrorStringWithErrorCode(-1, error);
        } else {
          checkErrorStringWithErrorCode(-1, errorMessages.deviceSelectionFailed);
        }
      },
    );
  }

  setSaveButtonEnabled(enabled: boolean) {
    const saveButton = getInputEl("btnSave");
    if (saveButton) {
      saveButton.disabled = !enabled;
      saveButton.style.backgroundColor = enabled ? "" : "#9E9E9E";
      saveButton.style.borderColor = enabled ? "" : "#9E9E9E";
      saveButton.style.color = enabled ? "" : "#fff";
      saveButton.style.cursor = enabled ? "" : "not-allowed";
      saveButton.style.opacity = enabled ? "" : "0.65";
    }
  }
  setScanButtonEnabled(enabled: boolean) {
    const scanButton = getInputEl("btnScan");
    if (scanButton) {
      scanButton.disabled = !enabled;
      scanButton.style.backgroundColor = enabled ? "" : "#9E9E9E";
      scanButton.style.borderColor = enabled ? "" : "#9E9E9E";
      scanButton.style.color = enabled ? "" : "#fff";
      scanButton.style.cursor = enabled ? "" : "not-allowed";
      scanButton.style.opacity = enabled ? "" : "0.65";
    }
  }
  // resize
  handleResizeEvent() {
    if (!this.editorShown) this.updateViewer();
  }

  removeAllImages() {
    this.dwtObject?.RemoveAllImages();
    this.dwtObject?.RemoveImage(0);
    this._setCanvasBackground();
  }

  removeCurrentImage() {
    this.dwtObject?.RemoveImage(this.dwtObject?.CurrentImageIndexInBuffer);
    if (this.dwtObject?.HowManyImagesInBuffer == 0)
      this.dwtObject?.RemoveImage(0);

    this._setCanvasBackground();
    this.updatePageInfo();
  }

  //--------
  updatePageInfo() {
    if (!this.dwtObject) {
      return;
    }

    const totalImage = getInputEl("DW_TotalImage");
    if (totalImage)
      totalImage.value = "" + this.dwtObject.HowManyImagesInBuffer;

    const currentImage = getInputEl("DW_CurrentImage");
    if (currentImage)
      currentImage.value = "" + (this.dwtObject.CurrentImageIndexInBuffer + 1);
    this.updateZoomInfo();
  }

  private updateZoomInfo() {
    if (!this.dwtObject) {
      return;
    }

    const spanZoom = getInputEl("DW_spanZoom");

    if (spanZoom) {
      if (this.dwtObject?.HowManyImagesInBuffer == 0) spanZoom.value = "100%";
      else spanZoom.value = Math.round(this.dwtObject?.Viewer.zoom * 100) + "%";
    }
  }

  // UI events
  // show files
  onclickSaveDocuments() {}

  onclickShowUploadedFiles() {}

  //------------------------
  // handle other events
  //------------------------
  handleCloseImageEditorUI() {
    this.updatePageInfo();
  }

  handleOnMouseClick() {
    this.updatePageInfo();
  }

  handleOnMouseWheel() {
    this.updatePageInfo();
  }

  handleOnIndexChangeDragDropDone() {
    this.updatePageInfo();
  }

  handleOnKeyDown() {
    this.updatePageInfo();
  }

  _setCanvasBackground() {
    if (!this.dwtObject?.Viewer) {
      return;
    }

    const scrollEl = document.querySelector(
      ".dvs-viewer-main .dvs-scroll-container",
    ) as HTMLElement;
    if (scrollEl) {
      scrollEl.style.background = "#F7FBFF";
    }
  }

  private _handleOnBufferChanged() {
    // The event OnBufferChanged is used here for monitoring the image buffer.
    this.dwtService.bufferSubject.next("changed");
    if (this.dwtObject?.HowManyImagesInBuffer === 0)
      this.dwtService.bufferSubject.next("empty");
    else this.dwtService.bufferSubject.next("filled");

    this._setCanvasBackground();
    this.updatePageInfo();
    setTimeout(() => this.updateZoomInfo(), 100);
  }

  private _handleOnBitmapChanged(type?: number) {
    if (type == 3) {
      this.updatePageInfo();
    }

    if (type == 4) this.updateZoomInfo();

    if (type == 5)
      //only ActiveX
      handleOnImageAreaDeselected();
  }

  private _handleOnPostTransfer() {
    this.updatePageInfo();
  }

  private _handleOnPostLoad() {
    this.updatePageInfo();
  }

  private _checkErrorString() {
    if (!this.dwtObject) {
      return false;
    }

    return checkErrorStringWithErrorCode(
      this.dwtObject?.ErrorCode,
      this.dwtObject?.ErrorString
    );
  }

  private _handleUploadError(
    input: { message: string }
  ) {
    checkErrorStringWithErrorCode(-1, input.message);
  }

  private _initDevices(devices: Device[]) {
    const twainsource = getSelectEl("source");
    if (twainsource) {
      twainsource.options.length = 0;
      const vCount = devices.length;
      let deviceName: string = "";

      for (let i = 0; i < vCount; i++) {
        // Get how many sources are installed in the system
        const option = new Option(devices[i].label, devices[i].name);
        if (i == 0) {
          option.selected = true;
          deviceName = option.value;
        }

        twainsource.options.add(option); // Add the sources in a drop-down list
      }

      if (vCount > 0) {
        this.handleDeviceChanged(deviceName);
      }
    }
  }

  private _downloadSamplePDF() {
    if (!this.dwtObject) return;

    appendStrongMessage("Downloaded image: ");
    const onSuccess = () => {
      checkErrorStringWithErrorCode(0, "Successful.");
      const divLoadAndDownload = getEl("divLoadAndDownload");
      if (divLoadAndDownload) divLoadAndDownload.parentNode?.removeChild(divLoadAndDownload);
      this._setCanvasBackground();
    };
    const onFailure = (errorCode: number, errorString: string) => {
      checkErrorStringWithErrorCode(errorCode, errorString);
      this._setCanvasBackground();
    };

    this.dwtObject.IfSSL = Dynamsoft.Lib.detect.ssl;
    let port = location.port === "" ? 80 : parseInt(location.port);
    if (Dynamsoft.Lib.detect.ssl === true) {
      port = location.port === "" ? 443 : parseInt(location.port);
    }
    this.dwtObject.HTTPPort = port;
    this.dwtObject.HTTPDownload(
      location.hostname,
      `${HOST}/assets/Images/DynamsoftSample.pdf`,
      onSuccess,
      onFailure,
    );
  }

  private _enableButtonForZoomInAndOut() {
    if (!this.dwtObject) {
      return;
    }

    const btnZoomIn = getEl("btnZoomIn");
    const zoom = Math.round(this.dwtObject.Viewer.zoom * 100);

    if (zoom >= 6500) {
      elAddClass(btnZoomIn, "grayimg");
      return;
    } else {
      elRemoveClass(btnZoomIn, "grayimg");

      const btnZoomOut = getEl("btnZoomOut");
      if (zoom <= 2) {
        elAddClass(btnZoomOut, "grayimg");
        return;
      } else {
        elRemoveClass(btnZoomOut, "grayimg");
      }
    }
  }

  // Check if the control is fully loaded.
  private _initedDynamicWebTWAIN(
    dynamicWebTWAINInstance: WebTwain,
    bNoDevices: boolean
  ) {
    const _divMessageContainer = getEl("DWTemessage");
    if (_divMessageContainer) {
      _divMessageContainer.ondblclick = () => {
        _divMessageContainer.innerHTML = "";
        _arrMessages.splice(0);
      };
    }

    if (!browserInfo.bWin) {
      const lblShowUI = getEl("lblShowUI");
      if (lblShowUI) lblShowUI.style.display = "none";

      const chkShowUI = getEl("ShowUI");
      if (chkShowUI) chkShowUI.style.display = "none";
    }

    // If the ErrorCode is 0, it means everything is fine for the control. It is fully loaded.
    if (dynamicWebTWAINInstance) {
      if (dynamicWebTWAINInstance.ErrorCode == 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const thumbnailViewer: any =
          dynamicWebTWAINInstance.Viewer.createThumbnailViewer();
        if (thumbnailViewer) {
          thumbnailViewer.showPageNumber = true;
          thumbnailViewer.selectedPageBackground = thumbnailViewer.background;
          thumbnailViewer.selectedPageBorder = "solid 2px #2F4FA7";
          thumbnailViewer.hoverPageBorder = "solid 2px #2F4FA7";
          thumbnailViewer.placeholderBackground = "#D1D1D1";
          thumbnailViewer.show();
          thumbnailViewer.hoverPageBackground = thumbnailViewer.background;
          thumbnailViewer.on("click", () => {
            this.handleOnMouseClick();
          });
          thumbnailViewer.on("dragdone", () => {
            this.handleOnIndexChangeDragDropDone();
          });
          thumbnailViewer.on("keydown", () => {
            this.handleOnKeyDown();
          });
        }

        dynamicWebTWAINInstance.Viewer.on("wheel", () => {
          this.handleOnMouseWheel();
        }); //H5 only

        dynamicWebTWAINInstance.Viewer.on("OnPaintDone", () => {
          this.handleOnMouseWheel();
        }); //ActiveX only

        dynamicWebTWAINInstance.Viewer.allowSlide = false;
        elHide(getEl("DWTNonInstallContainerID"));

        dynamicWebTWAINInstance.IfAllowLocalCache = true;
        dynamicWebTWAINInstance.ImageCaptureDriverType = 4;
        initFileType();

        const scrollEl = document.querySelector(
          ".dvs-viewer-main .dvs-scroll-container"
        ) as HTMLElement;
        if (scrollEl) {
          scrollEl.style.background = "#F7FBFF";
        }
        dynamicWebTWAINInstance.Viewer.background = "";
        thumbnailViewer.background = "#F7FBFF";

        const twainsource = getSelectEl("source");
        if (twainsource) {
          if (bNoDevices) this._downloadSamplePDF();

          // If source list need to be displayed, fill in the source items.
          if (bNoDevices) {
            const liNoScanner = getEl("pNoScanner");
            if (liNoScanner) {
              if (browserInfo.bWin) {
                liNoScanner.style.display = "block";
                liNoScanner.style.textAlign = "center";
              } else liNoScanner.style.display = "none";
            }

            const btnScan = getInputEl("btnScan");
            if (btnScan) {
              btnScan.disabled = true;
            }
          }

          if (!bNoDevices) {
            const divTwainType = getEl("divTwainType");
            if (divTwainType) divTwainType.style.display = "";

            const btnScan = getInputEl("btnScan");
            if (btnScan) {
              btnScan.disabled = false;
            }

            elAddClass(getEl("btnScan"), "btnScanActive");
          }

          _iLeft = 0;
          _iTop = 0;
          _iRight = 0;
          _iBottom = 0;

          for (let i = 0; i < document.links.length; i++) {
            if (document.links[i].className == "ClosetblLoadImage") {
              document.links[i].onclick = () => {
                this.hideNoScanners();
              };
            }
          }

          if (bNoDevices) {
            if (browserInfo.bWin) {
              this.showNoScanners();

              const Resolution = getEl("Resolution");
              if (Resolution) {
                Resolution.style.display = "none";
              }
            }
          } else {
            const divBlank = getEl("divBlank");
            if (divBlank) divBlank.style.display = "none";
          }

          this.updatePageInfo();

          dynamicWebTWAINInstance.RegisterEvent("CloseImageEditorUI", () => {
            this.editorShown = false;
            this.handleCloseImageEditorUI();
          });

          dynamicWebTWAINInstance.RegisterEvent("OnBufferChanged", () => {
            this._handleOnBufferChanged();
          });

          dynamicWebTWAINInstance.RegisterEvent("OnBitmapChanged", () => {
            this._handleOnBitmapChanged();
          });

          dynamicWebTWAINInstance.RegisterEvent("OnPostTransfer", () => {
            this._handleOnPostTransfer();
          });

          dynamicWebTWAINInstance.RegisterEvent(
            "OnPostLoad",
            () => {
              this._handleOnPostLoad();
            }
          );

          dynamicWebTWAINInstance.RegisterEvent("OnPostAllTransfers", () => {
            this.dwtObject?.CloseSource();
            this._setCanvasBackground();
            this.updatePageInfo();
          });

          dynamicWebTWAINInstance.RegisterEvent(
            "OnGetFilePath",
            ()=>{}
          );
          dynamicWebTWAINInstance.Viewer.on(
            "pageAreaSelected",
            handleOnImageAreaSelected
          );
          dynamicWebTWAINInstance.Viewer.on(
            "pageAreaUnselected",
            handleOnImageAreaDeselected
          );
        }
      }
    }
  }

  private toggleNoScanners() {
    const divNoScanners = getEl("divNoScanners");
    if (divNoScanners) {
      switch (divNoScanners.style.visibility) {
        case "":
        case "hidden":
          this.showNoScanners();
          break;
        case "visible":
          this.hideNoScanners();
          break;
        default:
          break;
      }
    }
  }
}

function checkErrorStringWithErrorCode(
  errorCode: number,
  errorString: string,
  responseString?: string
) {
  if (errorCode == 0) {
    appendMessage(
      "<span data-severity='success'><strong>" +
        errorString +
        "</strong></span><br />",
    );

    return true;
  }
  if (errorCode == -2115)
    //Cancel file dialog
    return true;
  else {
    if (errorCode == -2003) {
      if (responseString && responseString != "") {
        const errorMessageWindow = window.open(
          "",
          "ErrorMessage",
          "height=500,width=750,top=0,left=0,toolbar=no,menubar=no,scrollbars=no, resizable=no,location=no, status=no"
        );
        errorMessageWindow?.document.writeln(responseString);
      }
    }
    appendMessage(
      "<span data-severity='error'><strong>" +
        errorString +
        "</strong></span><br />"
    );
    return false;
  }
}
function addMessage(msg: unknown) {
  if (typeof msg === "string") {
    appendMessage(msg);
    appendMessage("<br />");
    return;
  }
  if (typeof msg !== "object" || msg === null) return;

  const error = msg as { code?: unknown; message?: unknown };
  if (typeof error.message !== "string") return;

  if (typeof error.code === "number") {
    checkErrorStringWithErrorCode(error.code, error.message);
  } else {
    appendMessage(error.message);
    appendMessage("<br />");
  }
}

function appendStrongMessage(strMessage: string) {
  appendMessage(["<strong>", strMessage, "</strong>"].join(""));
}

function appendMessage(strMessage: string) {
  _arrMessages.push(strMessage);
  const _divMessageContainer = getEl("DWTemessage");
  if (_divMessageContainer) {
    _divMessageContainer.innerHTML = _arrMessages.join("");
    const element = getEl("DWTdivMsg");
    if (element) element.scrollTop = element.scrollHeight;
  }
}

function hideLoadImageForLinux() {
  const btnLoad = getEl("btnLoad");
  if (btnLoad) {
    if (browserInfo.bLinux || browserInfo.bChromeOS)
      btnLoad.style.display = "none";
    else btnLoad.style.display = "";
  }

  const btnSave = getEl("btnSave");
  if (btnSave) {
    if (browserInfo.bLinux || browserInfo.bChromeOS)
      btnSave.style.display = "none";
    else btnSave.style.display = "";
  }
}

function initiateInputs() {
  if (browserInfo.bIE && browserInfo.bWin64) {
    let o = getEl("samplesource64bit");
    if (o) o.style.display = "inline";

    o = getEl("samplesource32bit");
    if (o) o.style.display = "none";
  }
}

function initFileType() {
  const fileType = getSelectEl("fileType");
  if (fileType) {
    fileType.options.length = 0;
    fileType.options.add(new Option("pdf", "pdf"));
    fileType.options.add(new Option("tif", "tif"));
    fileType.options.add(new Option("jpg", "jpg"));
    fileType.options.add(new Option("png", "png"));
    fileType.options.add(new Option("bmp", "bmp"));

    fileType.selectedIndex = 0;
  }

  const vAllPages = getInputEl("AllPages");
  if (vAllPages) vAllPages.checked = true;
}

function enableButtonForCrop(bEnable: boolean) {
  if (bEnable) {
    const btnCrop = getEl("btnCrop");
    if (btnCrop) btnCrop.style.display = "";
    const btnCropGray = getEl("btnCropGray");
    if (btnCropGray) btnCropGray.style.display = "none";
  } else {
    const btnCrop = getEl("btnCrop");
    if (btnCrop) btnCrop.style.display = "none";
    const btnCropGray = getEl("btnCropGray");
    if (btnCropGray) btnCropGray.style.display = "";
  }
}

function handleOnImageAreaSelected(
  index: number,
  rect: SelectionRectangle[]
) {
  if (rect.length > 0) {
    const currentRect = rect[rect.length - 1];
    _iLeft = currentRect.x;
    _iTop = currentRect.y;
    _iRight = currentRect.x + currentRect.width;
    _iBottom = currentRect.y + currentRect.height;

    enableButtonForCrop(true);
  }
}

function handleOnImageAreaDeselected() {
  _iLeft = 0;
  _iTop = 0;
  _iRight = 0;
  _iBottom = 0;

  enableButtonForCrop(false);
}

function initStyle() {
  const newCssStyle: string[] = [],
    screenWidth = screen.width,
    screenHeight = screen.height,
    isIE = browserInfo.bIE;

  if (
    screenWidth > 1600 &&
    screenWidth < 3441 &&
    screenHeight > 1200 &&
    screenHeight < 2000
  ) {
    newCssStyle.push(
      "\
      html,body { font-size: 16px; }\
    "
    );
  }

  if (screenWidth < 1280) {
    newCssStyle.push(
      "\
      .ds-dwt-content { width:983px;  }\
      #divEdit{ width:663px; }\
      #DWTcontainerTop,#dwtcontrolContainer,#dwt-NonInstallContainerID { width:665px; }\
      #ScanWrapper,#DWTdivMsg { width:315px;  }\
      #divNoScanners { width:275px;  }\
    "
    );
  } else if (screenWidth >= 1280 && screenWidth < 1792) {
    newCssStyle.push(
      "\
      .ds-dwt-content { width:1068px;  }\
      #divEdit{ width:663px; }\
      #DWTcontainerTop,#dwtcontrolContainer,#dwt-NonInstallContainerID { width:665px; }\
      #ScanWrapper,#DWTdivMsg { width:400px;  }\
      #divNoScanners { width:275px;  }\
    "
    );
  } else if (screenWidth >= 1792 && screenWidth < 3441) {
    newCssStyle.push(
      "\
      .ds-dwt-content { width:1395px;  }\
      #divEdit { width:928px; }\
      #DWTcontainerTop,#dwtcontrolContainer,#dwt-NonInstallContainerID { width:930px; }\
      #ScanWrapper,#DWTdivMsg { width:455px;  }\
      #divNoScanners { width:415px;  }\
    "
    );
  } else {
    newCssStyle.push(
      "\
      .ds-dwt-content { width:2820px;  }\
      #divEdit { width:1898px; }\
      #DWTcontainerTop,#dwtcontrolContainer,#dwt-NonInstallContainerID { width:1900px; }\
      #ScanWrapper,#DWTdivMsg { width:900px;  }\
      #divNoScanners { width:515px;  }\
    "
    );
  }

  if (screenHeight <= 1080) {
    newCssStyle.push(
      "\
      #dwt-NonInstallContainerID,#dwtcontrolContainer,#ScanWrapper  { height:760px; }\
    "
    );
  } else if (screenWidth == 1600 && screenHeight < 1440) {
    newCssStyle.push(
      "\
      #dwt-NonInstallContainerID,#dwtcontrolContainer,#ScanWrapper { height:848px; }\
    "
    );
  } else if (screenHeight > 1080 && screenHeight < 1440) {
    newCssStyle.push(
      "\
      #dwt-NonInstallContainerID,#dwtcontrolContainer,#ScanWrapper { height:880px; }\
    "
    );
  } else if (screenHeight >= 1440 && screenHeight < 2000) {
    newCssStyle.push(
      "\
      #dwt-NonInstallContainerID,#dwtcontrolContainer,#ScanWrapper { height:1050px; }\
    "
    );
  } else {
    newCssStyle.push(
      "\
      #dwt-NonInstallContainerID,#dwtcontrolContainer,#ScanWrapper { height:1900px; }\
    "
    );
  }

  if (
    screenWidth > 1440 &&
    screenWidth < 3441 &&
    screenHeight > 1080 &&
    screenHeight < 2000
  ) {
    newCssStyle.push(
      '\
      .operateGrp input[type="radio"] { width:25px; height:20px; }\
      #divProductDetail li:first-child label:first-child,  #divProductDetail li:nth-child(2) label:first-child { width:250px !important; } \
      #tblLoadImage { width:275px;height:128px;line-height:30px;}\
      #divSaveDetail li p { margin-bottom: 3px; }\
      #divSaveDetail li label { margin-right: 30px; }\
      #divSaveDetail li input[type="radio"], #divSaveDetail li input[type="checkbox"] { width:18px; height:18px; vertical-align: middle; }\
      #divSaveDetail #txt_CustomInfo { margin-top: 10px; }\
      #resultWrap { min-height:80px; }\
      #resultWrap #div-uploadedFile tr { height:30px; }\
      #resultWrap .title { font-size:16px; }\
      #source { margin-top: 10px; }\
      label[for="BW"] { margin-left: 15px !important; }\
      #Resolution { margin-left: 14px; }\
      #divProductDetail li label input[type="radio"] { width:18px; height:18px; }\
      #ScanWrapper select, #divSaveDetail input[type="text"] { height:30px; }\
      #ScanWrapper input[type="checkbox"], #ScanWrapper input[type="radio"] { margin-right: 6px; }\
    '
    );
  }

  if (screenHeight <= 1024) {
    if ((screenWidth == 1440 || screenWidth == 1600) && screenHeight == 900) {
      newCssStyle.push(
        "\
      #tabCon { height:255px }\
      "
      );
    } else {
      newCssStyle.push(
        "\
        #tabCon { height:245px } \
      "
      );
    }
  } else if (screenHeight < 2000) {
    if (
      (screenWidth == 1920 && screenHeight == 1080) ||
      (screenWidth == 1680 && screenHeight == 1050)
    ) {
      newCssStyle.push(
        "\
        #tabCon { height:242px; padding-top: 15px }\
      "
      );
    } else if (screenWidth == 1400 && screenHeight == 1050) {
      newCssStyle.push(
        "\
        #tabCon { height:255px; padding-top: 15px }\
      "
      );
    } else if (screenWidth > 3000 && screenHeight <= 1080) {
      newCssStyle.push(
        "\
        #tabCon { height:560px; padding-top: 15px }\
      "
      );
    } else if (screenWidth < 3441 && screenHeight < 1440) {
      newCssStyle.push(
        "\
        #tabCon { height:273px; padding-top: 15px }\
      "
      );
    } else if (screenWidth < 3441) {
      newCssStyle.push(
        "\
        #tabCon { height:280px; padding-top: 15px }\
      "
      );
    }
  }

  if (screenHeight <= 1024) {
    if (screenHeight == 900) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:198px }\
      "
      );
    } else {
      newCssStyle.push(
        "\
      #DWTdivMsg{ height:210px; }\
      "
      );
    }
  } else if (screenHeight > 1024 && screenHeight <= 1200) {
    if (screenWidth == 1400 && screenHeight == 1050) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:200px }\
      "
      );
    } else if (screenWidth == 2048 && screenHeight == 1152) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:282px }\
      "
      );
    } else if (screenWidth == 1600 && screenHeight == 1200) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:266px }\
      "
      );
    } else if (screenWidth == 1920 && screenHeight == 1200) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:300px }\
      "
      );
    } else if (screenWidth == 3840 && screenHeight == 1080) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:350px }\
      "
      );
    } else {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:210px }\
      "
      );
    }
  } else if (screenHeight > 1200) {
    if (screenHeight == 1392 || screenHeight == 1344) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:285px }\
      "
      );
    } else if (screenWidth == 1920 && screenHeight == 1440) {
      newCssStyle.push(
        "\
      #DWTdivMsg { height:445px }\
      "
      );
    } else if (screenHeight < 2000) {
      newCssStyle.push(
        "\
        #DWTdivMsg{ height:440px; }\
      "
      );
    } else {
      newCssStyle.push(
        "\
        #DWTdivMsg{ height:600px; }\
      "
      );
    }
  }

  if (screenHeight < 900) {
    newCssStyle.push(
      "\
    #dwtcontrolContainer { margin: 5px 0 20px 0; }\
    "
    );
  } else if (screenHeight > 1200 && screenHeight < 2000) {
    newCssStyle.push(
      "\
      #divSaveDetail li:nth-child(2) { padding-top: 5px; }\
    "
    );
  }
  newCssStyle.push(".ds-dwt-content { display:block }");

  if (isIE) {
    const styleSheet = (
      document as Document & {
        createStyleSheet(): { cssText: string };
      }
    ).createStyleSheet();
    styleSheet.cssText = newCssStyle.join("");
  } else {
    const styleEl = document.createElement("style");
    styleEl.textContent = newCssStyle.join("");
    document.body.appendChild(styleEl);
  }
}

export function getImageType(fileExtension: string): number {
  const lowercaseFormat = fileExtension.toLocaleLowerCase();
  let ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_PDF;
  switch (lowercaseFormat) {
    case "bmp":
      ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_BMP;
      break;
    case "jpg":
      ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_JPG;
      break;
    case "tif":
      ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_TIF;
      break;
    case "png":
      ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_PNG;
      break;
    case "pdf":
      ret = Dynamsoft.DWT.EnumDWT_ImageType.IT_PDF;
      break;
  }

  return ret;
}
