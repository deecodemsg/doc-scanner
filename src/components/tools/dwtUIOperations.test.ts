import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { waitFor } from "@testing-library/react";
import { DwtUIOperations, getImageType } from "./dwtUIOperations";
import type { Device, DwtService } from "./dwtService";
import type { Device as DwtDevice } from "dwt/dist/types/WebTwain.Acquire";
import type { WebTwain } from "dwt/dist/types/WebTwain";
import { environment } from "../../environments/environment";
import { browserInfo } from "./common";
import errorMessages from "../errorMessages";

const imageTypes = {
  IT_BMP: 0,
  IT_JPG: 1,
  IT_TIF: 2,
  IT_PNG: 3,
  IT_PDF: 4,
  IT_MULTIPAGE_TIF: 5,
  IT_MULTIPAGE_PDF: 6,
};

jest.mock("dwt", () => ({
  __esModule: true,
  default: {
    DWT: {
      EnumDWT_ImageType: {
        IT_BMP: 0,
        IT_JPG: 1,
        IT_TIF: 2,
        IT_PNG: 3,
        IT_PDF: 4,
        IT_MULTIPAGE_TIF: 5,
        IT_MULTIPAGE_PDF: 6,
      },
      EnumDWT_UploadDataFormat: { Binary: 0 },
    },
  },
}));
const originalDynamsoft = Object.getOwnPropertyDescriptor(globalThis, "Dynamsoft");
const originalScreen = Object.getOwnPropertyDescriptor(globalThis, "screen");
const originalProductKey = environment.Dynamsoft.dwtProductKey;

describe("DwtUIOperations", () => {
  let operations: DwtUIOperations;
  let service: DwtService;
  let dwtObject: {
    HowManyImagesInBuffer: number;
    CurrentImageIndexInBuffer: number;
    ErrorCode: number;
    ErrorString: string;
    Viewer: {
      zoom: number;
      background: string;
      cursor: string;
      fitWindow: ReturnType<typeof jest.fn>;
    };
    [key: string]: unknown;
  };

  beforeEach(() => {
    environment.Dynamsoft.dwtProductKey = "test-product-key";
    Object.defineProperty(globalThis, "Dynamsoft", {
      configurable: true,
      writable: true,
      value: {
        DWT: {
          EnumDWT_ImageType: imageTypes,
          JSVersion: "18.5.0",
          ServerVersionInfo: "18.5.0",
          ServerMacVersionInfo: "18.5.0",
          ServerLinuxVersionInfo: "18.5.0",
        },
        Lib: { detect: { ssl: false } },
      },
    });
    document.body.innerHTML = `
      <div id="DWTemessage"></div>
      <div id="DWTdivMsg"></div>
      <div id="viewer"><span></span></div>
      <input id="DW_TotalImage">
      <input id="DW_CurrentImage">
      <input id="DW_spanZoom">
      <input id="btnZoomIn">
      <input id="btnZoomOut">
      <input id="btnOrigSize">
      <input id="btnFitWindow">
      <input id="btnHand">
      <input id="btnHand_selected">
      <button id="btnPanTool"></button>
      <button id="btnSelectTool"></button>
      <button id="btnCrop"></button>
      <button id="btnCropGray"></button>
      <input id="btnSelect">
      <input id="btnSelect_selected">
      <input id="txt_CustomInfo" value="metadata">
      <select id="source"></select>
      <select id="fileType"><option value="old">old</option></select>
      <input id="AllPages">
      <input id="ShowUI">
      <input id="btnSave">
      <input id="btnScan">
      <div id="DWTNonInstallContainerID"></div>
      <div id="divTwainType"></div>
      <div id="divBlank"></div>
      <div id="pNoScanner"></div>
      <div id="divNoScanners"></div>
      <div id="Resolution"></div>
      <div id="divLoadAndDownload"></div>
    `;

    operations = new DwtUIOperations("viewer");
    service = Reflect.get(operations, "dwtService") as DwtService;
    dwtObject = {
      HowManyImagesInBuffer: 3,
      CurrentImageIndexInBuffer: 1,
      ErrorCode: 0,
      ErrorString: "",
      Viewer: {
        zoom: 1,
        background: "#ffffff",
        cursor: "",
        fitWindow: jest.fn(),
      },
      RotateLeft: jest.fn(),
      Crop: jest.fn(),
      RemoveAllImages: jest.fn().mockReturnValue(true),
      RemoveImage: jest.fn(),
      CloseSource: jest.fn(),
    };
    Reflect.set(operations, "dwtObject", dwtObject);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    jest.restoreAllMocks();
    if (originalDynamsoft) {
      Object.defineProperty(globalThis, "Dynamsoft", originalDynamsoft);
    } else {
      Reflect.deleteProperty(globalThis, "Dynamsoft");
    }
    if (originalScreen) {
      Object.defineProperty(globalThis, "screen", originalScreen);
    }
    environment.Dynamsoft.dwtProductKey = originalProductKey;
  });

  it("maps file extensions to DWT image types", () => {
    expect(getImageType("BMP")).toBe(imageTypes.IT_BMP);
    expect(getImageType("jpg")).toBe(imageTypes.IT_JPG);
    expect(getImageType("tif")).toBe(imageTypes.IT_TIF);
    expect(getImageType("png")).toBe(imageTypes.IT_PNG);
    expect(getImageType("pdf")).toBe(imageTypes.IT_PDF);
    expect(getImageType("unknown")).toBe(imageTypes.IT_PDF);
  });

  it("injects generated layout rules through a style element", () => {
    jest.spyOn(service, "init").mockImplementation(() => {});
    operations.onPageInit(jest.fn());
    const styleElement = document.body.querySelector("style");

    expect(styleElement).not.toBeNull();
    expect(styleElement?.textContent).toContain(".ds-dwt-content");
  });

  it("reports an empty image buffer and updates page and zoom information", () => {
    dwtObject.HowManyImagesInBuffer = 0;
    expect(operations.checkIfImagesInBuffer()).toBe(false);
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      errorMessages.documentRequired,
    );

    dwtObject.HowManyImagesInBuffer = 3;
    expect(operations.checkIfImagesInBuffer()).toBe(true);
    operations.updatePageInfo();

    expect((document.getElementById("DW_TotalImage") as HTMLInputElement).value).toBe("3");
    expect((document.getElementById("DW_CurrentImage") as HTMLInputElement).value).toBe("2");
    expect((document.getElementById("DW_spanZoom") as HTMLInputElement).value).toBe("100%");
  });

  it("shows informational save feedback without marking it as an error", () => {
    operations.showInfoMessage(
      "Save cancelled. Your document is still available.",
    );

    const message = document.getElementById("DWTemessage");
    expect(message?.textContent).toContain(
      "Save cancelled. Your document is still available.",
    );
    expect(message?.innerHTML).toMatch(/data-severity=["']info["']/);
  });

  it("updates zoom and switches between original and fit-window controls", () => {
    operations.onclickZoomIn();
    expect(dwtObject.Viewer.zoom).toBe(1.05);
    operations.onclickZoomOut();
    expect(dwtObject.Viewer.zoom).toBe(1);

    operations.onclickOrigSize();
    expect((document.getElementById("btnOrigSize") as HTMLElement).style.display).toBe("none");
    expect((document.getElementById("btnFitWindow") as HTMLElement).style.display).toBe("");

    operations.onclickFitWindow();
    expect(dwtObject.Viewer.fitWindow).toHaveBeenCalledTimes(1);
    expect((document.getElementById("btnOrigSize") as HTMLElement).style.display).toBe("");
    expect((document.getElementById("btnFitWindow") as HTMLElement).style.display).toBe("none");

    dwtObject.Viewer.zoom = 0.02;
    operations.onclickZoomOut();
    expect(dwtObject.Viewer.zoom).toBe(0.02);
    dwtObject.Viewer.zoom = 65;
    operations.onclickZoomIn();
    expect(dwtObject.Viewer.zoom).toBe(65);
  });

  it("toggles scanner tips and hand/select modes", () => {
    operations.showNoScanners();
    expect((document.getElementById("divNoScanners") as HTMLElement).style.visibility).toBe("visible");
    expect((document.getElementById("Resolution") as HTMLElement).style.visibility).toBe("hidden");

    operations.hideNoScanners();
    expect((document.getElementById("divNoScanners") as HTMLElement).style.visibility).toBe("hidden");
    expect((document.getElementById("Resolution") as HTMLElement).style.visibility).toBe("visible");

    operations.onclickHandButton();
    expect(dwtObject.Viewer.cursor).toBe("pointer");
    expect(document.getElementById("btnPanTool")?.getAttribute("aria-pressed")).toBe("true");
    operations.onclickSelect();
    expect(dwtObject.Viewer.cursor).toBe("crosshair");
    expect(document.getElementById("btnPanTool")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("saves all pages locally as a multipage PDF", async () => {
    const saveLocally = jest
      .spyOn(service, "saveLocally")
      .mockResolvedValue({ name: "scan.pdf", path: "/scans/scan.pdf" });

    await expect(
      operations.save("local", "scan", "PDF", "true"),
    ).resolves.toEqual({ name: "scan.pdf", path: "/scans/scan.pdf" });

    expect(saveLocally).toHaveBeenCalledWith(
      [0, 1, 2],
      imageTypes.IT_MULTIPAGE_PDF,
      "scan",
      true,
    );
  });

  it("uses multipage TIFF only when saving more than one page", async () => {
    const saveLocally = jest
      .spyOn(service, "saveLocally")
      .mockResolvedValue({ name: "scan.tif", path: "/scans/scan.tif" });

    await operations.save("local", "scan", "tif", "true");
    expect(saveLocally).toHaveBeenLastCalledWith(
      [0, 1, 2],
      imageTypes.IT_MULTIPAGE_TIF,
      "scan",
      true,
    );

    dwtObject.HowManyImagesInBuffer = 1;
    await operations.save("local", "page", "tif", "true");
    expect(saveLocally).toHaveBeenLastCalledWith(
      [0],
      imageTypes.IT_TIF,
      "page",
      true,
    );
  });

  it("saves only the selected page and handles local-save errors", async () => {
    const saveLocally = jest
      .spyOn(service, "saveLocally")
      .mockResolvedValueOnce({ name: "page.png", path: "/scans/page.png" })
      .mockRejectedValueOnce("disk full")
      .mockRejectedValueOnce({ code: -1, message: "permission denied" });

    await expect(
      operations.save("local", "page", "png", "false"),
    ).resolves.toEqual({ name: "page.png", path: "/scans/page.png" });
    expect(saveLocally).toHaveBeenNthCalledWith(
      1,
      [1],
      imageTypes.IT_PNG,
      "page",
      true,
    );

    await expect(operations.save("local", "page", "png", "false")).rejects.toBe("disk full");
    await expect(operations.save("local", "page", "png", "false")).rejects.toEqual({ code: -1, message: "permission denied" });
  });

  it("uploads the current page with custom information", async () => {
    const uploadToServer = jest
      .spyOn(service, "uploadToServer")
      .mockResolvedValue({ name: "scan.jpg" });
    await expect(
      operations.save("server", "scan", "jpg", "false", "inbox"),
    ).resolves.toEqual({ name: "scan.jpg" });

    expect(uploadToServer).toHaveBeenCalledWith(
      [1],
      imageTypes.IT_JPG,
      "scan",
      "metadata",
      "inbox",
    );
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain("Document uploaded successfully.");
  });

  it("uploads with null custom information when the field is blank", async () => {
    (document.getElementById("txt_CustomInfo") as HTMLInputElement).value = "";
    const uploadToServer = jest.spyOn(service, "uploadToServer").mockResolvedValue({ name: "scan.pdf" });
    await operations.save("server", "scan", "pdf", "false");
    expect(uploadToServer).toHaveBeenCalledWith([1], imageTypes.IT_PDF, "scan", null, undefined);
  });

  it("handles a failed server upload", async () => {
    jest.spyOn(service, "uploadToServer").mockRejectedValue("upload failed");

    await operations.save("server", "scan", "jpg", "false");

    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "upload failed",
    );
  });

  it("does not save when there is no DWT object or no buffered image", async () => {
    const saveLocally = jest.spyOn(service, "saveLocally");
    Reflect.set(operations, "dwtObject", undefined);
    expect(operations.save("local", "scan", "pdf", "true")).toBeUndefined();

    Reflect.set(operations, "dwtObject", dwtObject);
    dwtObject.HowManyImagesInBuffer = 0;
    expect(operations.save("local", "scan", "pdf", "true")).toBeUndefined();
    expect(saveLocally).not.toHaveBeenCalled();
  });

  it("covers save cancellations and structured upload errors", async () => {
    jest.spyOn(service, "saveLocally").mockRejectedValue("User cancelled the operation.");
    await expect(operations.save("local", "scan", "png", "false")).resolves.toBeUndefined();

    const upload = jest.spyOn(service, "uploadToServer").mockRejectedValue({ code: 500, message: "server rejected file" });
    await operations.save("server", "scan", "pdf", "false");
    expect(upload).toHaveBeenCalledWith([1], imageTypes.IT_PDF, "scan", "metadata", undefined);
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain("server rejected file");
  });

  it("handles failed buffer clearing, placeholder devices, and non-string selection errors", async () => {
    const selectDevice = jest.spyOn(service, "selectADevice");
    dwtObject.RemoveAllImages = jest.fn().mockReturnValue(false);
    operations.handleDeviceChanged("scanner-1");
    expect(selectDevice).not.toHaveBeenCalled();
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(errorMessages.previousScanRemovalFailed);

    dwtObject.HowManyImagesInBuffer = 0;
    operations.handleDeviceChanged("Choose...");
    expect(selectDevice).not.toHaveBeenCalled();

    selectDevice.mockRejectedValue({ code: 9 });
    operations.handleDeviceChanged("scanner-error");
    await waitFor(() => expect(document.getElementById("DWTemessage")?.innerHTML).toContain(errorMessages.deviceSelectionFailed));
  });

  it("covers nonmatching source completion, bitmap event types, and scanner tip toggling", async () => {
    const source = document.getElementById("source") as HTMLSelectElement;
    source.add(new Option("Different scanner", "other"));
    source.value = "other";
    const enableSave = jest.spyOn(operations, "setSaveButtonEnabled");
    jest.spyOn(service, "selectADevice").mockResolvedValue(true);
    operations.handleDeviceChanged("scanner-1");
    await waitFor(() => expect(service.selectADevice).toHaveBeenCalledWith("scanner-1"));
    expect(enableSave).toHaveBeenCalledWith(false);

    const updatePage = jest.spyOn(operations, "updatePageInfo");
    const updateZoom = jest.spyOn(operations as unknown as { updateZoomInfo: () => void }, "updateZoomInfo");
    const bitmapChanged = Reflect.get(operations, "_handleOnBitmapChanged") as (type?: number) => void;
    bitmapChanged.call(operations, 3);
    bitmapChanged.call(operations, 4);
    bitmapChanged.call(operations, 5);
    expect(updatePage).toHaveBeenCalled();
    expect(updateZoom).toHaveBeenCalled();

    const toggle = Reflect.get(operations, "toggleNoScanners") as () => void;
    toggle.call(operations);
    expect((document.getElementById("divNoScanners") as HTMLElement).style.visibility).toBe("visible");
    toggle.call(operations);
    expect((document.getElementById("divNoScanners") as HTMLElement).style.visibility).toBe("hidden");
  });

  it("handles empty optional utility actions and missing viewer callbacks", () => {
    const empty = new DwtUIOperations("missing-viewer");
    expect(empty.getContainerId()).toBe("missing-viewer");
    empty.onclickSaveDocuments();
    empty.onclickShowUploadedFiles();
    empty.updatePageInfo();
    empty.handleResizeEvent();
    empty._setCanvasBackground();
    empty.destroy();
    expect(empty.hasImagesInBuffer()).toBe(false);

    dwtObject.HowManyImagesInBuffer = 1;
    dwtObject.ErrorCode = 12;
    dwtObject.ErrorString = "TWAIN error";
    operations.onclickRotateLeft();
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain("TWAIN error");
  });

  it("covers enabled controls, page removal states, and absent page fields", () => {
    operations.setSaveButtonEnabled(true);
    expect((document.getElementById("btnSave") as HTMLButtonElement).disabled).toBe(false);
    operations.setSaveButtonEnabled(false);
    expect((document.getElementById("btnSave") as HTMLButtonElement).style.cursor).toBe("not-allowed");

    dwtObject.HowManyImagesInBuffer = 2;
    operations.removeCurrentImage();
    expect(dwtObject.RemoveImage).toHaveBeenCalledWith(1);
    expect(dwtObject.RemoveImage).not.toHaveBeenCalledWith(0);
    document.getElementById("DW_TotalImage")?.remove();
    document.getElementById("DW_CurrentImage")?.remove();
    document.getElementById("DW_spanZoom")?.remove();
    operations.updatePageInfo();
    operations.onclickSaveDocuments();
    operations.onclickShowUploadedFiles();
  });

  it("covers empty image selections, invalid DWT setup, and the default scanner-tip state", () => {
    const emptySelection = Reflect.get(operations, "_handleOnBitmapChanged") as (type?: number) => void;
    emptySelection.call(operations, 2);
    const toggle = Reflect.get(operations, "toggleNoScanners") as () => void;
    const tips = document.getElementById("divNoScanners") as HTMLElement;
    tips.style.visibility = "collapse";
    toggle.call(operations);
    expect(tips.style.visibility).toBe("collapse");

    Reflect.set(operations, "dwtObject", undefined);
    const download = Reflect.get(operations, "_downloadSamplePDF") as () => void;
    download.call(operations);
    operations.updatePageInfo();
    operations._setCanvasBackground();
  });

  it("returns no result for unsupported save destinations", () => {
    expect(operations.save("unknown", "scan", "pdf", "true")).toBeUndefined();
  });

  it("binds and unbinds the viewer and thumbnail events", () => {
    const thumbnailEvents = new Map<string, (...args: unknown[]) => void>();
    const thumbnail = {
      show: jest.fn(),
      updateViewMode: jest.fn(),
      on: jest.fn((name: string, handler: (...args: unknown[]) => void) =>
        thumbnailEvents.set(name, handler),
      ),
    };
    const viewerEvents = new Map<string, (...args: unknown[]) => void>();
    const viewer = {
      bind: jest.fn(),
      unbind: jest.fn(() => true),
      createThumbnailViewer: jest.fn(() => thumbnail),
      off: jest.fn(),
      on: jest.fn((name: string, handler: (...args: unknown[]) => void) =>
        viewerEvents.set(name, handler),
      ),
      show: jest.fn(),
      fitWindow: jest.fn(),
      zoom: 1,
      background: "#ffffff",
      cursor: "",
    };
    Reflect.set(operations, "dwtObject", { Viewer: viewer });

    expect(operations.updateViewer()).toBe(true);
    operations.bindViewer();

    expect(viewer.bind).toHaveBeenCalledWith(document.getElementById("viewer"));
    expect(viewer.off).toHaveBeenCalledWith("imageRightClick");
    expect(thumbnail.updateViewMode).toHaveBeenCalledWith({ columns: 1, rows: 3 });
    expect(thumbnailEvents.has("click")).toBe(true);
    expect(thumbnailEvents.has("dragdone")).toBe(true);
    expect(thumbnailEvents.has("keydown")).toBe(true);
    expect(viewerEvents.has("wheel")).toBe(true);

    expect(operations.unBindViewer()).toBe(true);
    expect(document.getElementById("viewer")?.children).toHaveLength(0);
  });

  it("shows a viewer error when unbinding fails", () => {
    const viewer = { unbind: jest.fn(() => false) };
    Reflect.set(operations, "dwtObject", {
      ErrorString: "viewer error",
      Viewer: viewer,
    });

    expect(operations.unBindViewer()).toBe(false);
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "viewer error",
    );
  });

  it("rotates the current image and opens the image editor", () => {
    const show = jest.fn();
    Reflect.set(dwtObject.Viewer, "createImageEditor", jest.fn(() => ({ show })));

    operations.onclickRotateLeft();
    operations.onclickShowImageEditor();

    expect(dwtObject.RotateLeft).toHaveBeenCalledWith(1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(Reflect.get(operations, "editorShown")).toBe(true);
  });

  it("removes all pages and refreshes page information after removing one", () => {
    operations.removeAllImages();
    expect(dwtObject.RemoveAllImages).toHaveBeenCalledTimes(1);
    expect(dwtObject.RemoveImage).toHaveBeenCalledWith(0);

    dwtObject.HowManyImagesInBuffer = 0;
    operations.removeCurrentImage();
    expect(dwtObject.RemoveImage).toHaveBeenNthCalledWith(2, 1);
    expect(dwtObject.RemoveImage).toHaveBeenNthCalledWith(3, 0);
    expect((document.getElementById("DW_TotalImage") as HTMLInputElement).value).toBe("0");
  });

  it("loads an image and handles a failed load", async () => {
    const load = jest.spyOn(service, "load").mockResolvedValue(true);
    const setCanvasBackground = jest.spyOn(operations, "_setCanvasBackground");

    operations.loadImage();
    await waitFor(() => expect(setCanvasBackground).toHaveBeenCalledTimes(1));
    expect(load).toHaveBeenCalledTimes(1);
    expect(document.getElementById("divLoadAndDownload")).toBeNull();

    load.mockRejectedValue({ code: -1, message: "load failed" });
    operations.loadImage();
    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "load failed",
      ),
    );
    expect(setCanvasBackground).toHaveBeenCalledTimes(2);
  });

  it("updates WIA source controls and reports device-selection errors", async () => {
    const source = document.getElementById("source") as HTMLSelectElement;
    source.add(new Option("WIA scanner", "WIA-scanner"));
    source.value = "WIA-scanner";
    const showUI = document.getElementById("ShowUI") as HTMLInputElement;
    showUI.checked = true;
    const selectADevice = jest
      .spyOn(service, "selectADevice")
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce("device error");

    operations.handleDeviceChanged("WIA-scanner");
    await waitFor(() => expect(selectADevice).toHaveBeenCalledTimes(1));
    expect(showUI.disabled).toBe(true);
    expect(showUI.checked).toBe(false);

    operations.handleDeviceChanged("scanner-error");
    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "device error",
      ),
    );
  });

  it("reports unsuccessful device selection and keeps TWAIN UI enabled", async () => {
    const source = document.getElementById("source") as HTMLSelectElement;
    source.add(new Option("TWAIN scanner", "TWAIN-scanner"));
    const showUI = document.getElementById("ShowUI") as HTMLInputElement;
    const selectADevice = jest
      .spyOn(service, "selectADevice")
      .mockResolvedValue(false);

    operations.handleDeviceChanged("TWAIN-scanner");

    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        errorMessages.deviceSelectionFailed,
      ),
    );
    expect(selectADevice).toHaveBeenCalledWith("TWAIN-scanner");
    expect(showUI.disabled).toBe(false);
  });

  it("acquires an image after selecting the requested device", async () => {
    const selectADevice = jest.spyOn(service, "selectADevice").mockResolvedValue(true);
    const acquire = jest.spyOn(service, "acquire").mockResolvedValue(true);
    operations.acquireImage("scanner-1", { Resolution: 300 });

    await waitFor(() => {
      expect(selectADevice).toHaveBeenCalledWith("scanner-1");
      expect(acquire).toHaveBeenCalledWith({ Resolution: 300 });
      expect(document.getElementById("DWTemessage")?.textContent).toContain(
        "Document scanned successfully.",
      );
    });
  });

  it("reports an acquisition failure", async () => {
    jest.spyOn(service, "selectADevice").mockResolvedValue(true);
    jest.spyOn(service, "acquire").mockRejectedValue("scan failed");

    operations.acquireImage("scanner-1", {});

    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "scan failed",
      ),
    );
  });

  it("normalizes scanner-not-found, structured, and empty acquisition errors", async () => {
    const selectDevice = jest.spyOn(service, "selectADevice").mockResolvedValue(true);
    const acquire = jest.spyOn(service, "acquire");

    acquire.mockRejectedValueOnce("Imaging device not found");
    operations.acquireImage("scanner-1", {});
    await waitFor(() => expect(document.getElementById("DWTemessage")?.textContent).toContain("Make sure the selected scanner is powered on"));

    acquire.mockRejectedValueOnce({ message: "scanner transport failed" });
    operations.acquireImage("scanner-1", {});
    await waitFor(() => expect(document.getElementById("DWTemessage")?.textContent).toContain("scanner transport failed"));

    acquire.mockRejectedValueOnce({ code: -1 });
    operations.acquireImage("scanner-1", {});
    await waitFor(() => expect(document.getElementById("DWTemessage")?.textContent).toContain("The scan couldn't be completed"));

    acquire.mockRejectedValueOnce("Webcam capture failed (0)");
    operations.acquireImage("scanner-1", {});
    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.textContent).toContain(
        errorMessages.scanCameraUnavailable,
      ),
    );
    expect(selectDevice).toHaveBeenCalledTimes(4);
  });

  it("reports a device-selection failure without starting acquisition", async () => {
    const selectADevice = jest
      .spyOn(service, "selectADevice")
      .mockRejectedValue("device unavailable");
    const acquire = jest.spyOn(service, "acquire");

    operations.acquireImage("missing-scanner", {});

    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "device unavailable",
      ),
    );
    expect(selectADevice).toHaveBeenCalledWith("missing-scanner");
    expect(acquire).not.toHaveBeenCalled();
  });

  it("refreshes the viewer on resize only when the editor is closed", () => {
    const updateViewer = jest
      .spyOn(operations, "updateViewer")
      .mockReturnValue(true);

    operations.handleResizeEvent();
    expect(updateViewer).toHaveBeenCalledTimes(1);

    Reflect.set(operations, "editorShown", true);
    operations.handleResizeEvent();
    expect(updateViewer).toHaveBeenCalledTimes(1);
  });

  it("updates the viewer background when the buffer is empty", () => {
    const scrollContainer = {
      style: { background: "" },
    } as unknown as HTMLElement;
    jest.spyOn(document, "querySelector").mockReturnValue(scrollContainer);
    dwtObject.HowManyImagesInBuffer = 0;

    operations._setCanvasBackground();

    expect(scrollContainer.style.background).toBe("#F7FBFF");
  });

  it("updates the viewer background when images are present", () => {
    const scrollContainer = {
      style: { background: "" },
    } as unknown as HTMLElement;
    jest.spyOn(document, "querySelector").mockReturnValue(scrollContainer);
    dwtObject.HowManyImagesInBuffer = 2;

    operations._setCanvasBackground();

    expect(scrollContainer.style.background).toBe("#F7FBFF");
  });

  it("refreshes page details after viewer callbacks", () => {
    const updatePageInfo = jest.spyOn(operations, "updatePageInfo");

    operations.handleCloseImageEditorUI();
    operations.handleOnMouseClick();
    operations.handleOnMouseWheel();
    operations.handleOnIndexChangeDragDropDone();
    operations.handleOnKeyDown();

    expect(updatePageInfo).toHaveBeenCalledTimes(5);
    expect((document.getElementById("DW_TotalImage") as HTMLInputElement).value).toBe("3");
    expect((document.getElementById("DW_CurrentImage") as HTMLInputElement).value).toBe("2");
  });

  it("updates zoom controls when public zoom actions reach their limits", () => {
    dwtObject.Viewer.zoom = 64.95;
    operations.onclickZoomIn();
    expect(dwtObject.Viewer.zoom).toBe(65);
    expect(document.getElementById("btnZoomIn")?.classList.contains("grayimg")).toBe(
      true,
    );

    dwtObject.Viewer.zoom = 0.07;
    operations.onclickZoomOut();
    expect(dwtObject.Viewer.zoom).toBeCloseTo(0.02);
    expect(document.getElementById("btnZoomOut")?.classList.contains("grayimg")).toBe(
      true,
    );
  });

  it("does not select an empty or placeholder device", () => {
    const selectADevice = jest.spyOn(service, "selectADevice");

    operations.handleDeviceChanged("");
    operations.handleDeviceChanged("Choose...");

    expect(selectADevice).not.toHaveBeenCalled();
  });

  it("reports initialization errors from the DWT service", () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(service, "init").mockImplementation((_onReady, onError) =>
      onError("initialization failed"),
    );

    operations.onPageInit(jest.fn());
    service.bufferSubject.next("empty");
    service.bufferSubject.next("changed");
    service.bufferSubject.next("other");
    service.generalSubject.next({
      type: "deviceName",
      deviceName: "Scanner A",
    });
    service.generalSubject.next({ type: "uploadError", message: "upload failed" });

    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "We couldn't connect to the scanner service.",
    );
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "upload failed",
    );
    expect(log).toHaveBeenCalledWith("There is no image in the buffer.");
  });

  it("warns when no scanner license key is configured", () => {
    environment.Dynamsoft.dwtProductKey = "   ";
    jest.spyOn(service, "init").mockImplementation(() => {});
    operations.onPageInit(jest.fn());
    expect(document.getElementById("DWTemessage")?.textContent).toContain(
      "couldn't verify the scanner license",
    );
  });

  it("reports errors when device discovery fails during initialization", async () => {
    jest.spyOn(operations, "bindViewer").mockImplementation(() => {});
    jest.spyOn(service, "init").mockImplementation((onReady) =>
      onReady(dwtObject as unknown as WebTwain),
    );
    jest.spyOn(service, "getDevices").mockRejectedValue(
      new Error("device discovery failed"),
    );

    operations.onPageInit(jest.fn());

    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "device discovery failed",
      ),
    );
  });

  it("cleans up subscriptions and service resources on destroy", () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(service, "init").mockImplementation(() => {});
    Reflect.set(dwtObject, "dispose", jest.fn());
    Reflect.set(operations, "dwtObject", dwtObject);
    const unbindViewer = jest
      .spyOn(operations, "unBindViewer")
      .mockReturnValue(true);
    const destroyService = jest.spyOn(service, "destroy");
    Reflect.set(service, "_dwtObject", dwtObject);

    operations.onPageInit(jest.fn());
    operations.destroy();
    service.bufferSubject.next("empty");

    expect(unbindViewer).toHaveBeenCalledTimes(1);
    expect(destroyService).toHaveBeenCalledTimes(1);
    expect(dwtObject.dispose).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("safely skips viewer actions when DWT is unavailable or has no images", () => {
    Reflect.set(operations, "dwtObject", undefined);

    expect(operations.updateViewer()).toBe(false);
    operations.bindViewer();
    operations.onclickShowImageEditor();
    operations.onclickRotateLeft();
    operations.onclickCrop();
    operations.onclickZoomIn();
    operations.onclickZoomOut();
    operations.onclickOrigSize();
    operations.onclickFitWindow();
    operations.onclickHandButton();

    Reflect.set(operations, "dwtObject", dwtObject);
    dwtObject.HowManyImagesInBuffer = 0;
    operations.onclickShowImageEditor();
    operations.onclickRotateLeft();
    operations.onclickCrop();
    operations.onclickZoomIn();
    operations.onclickZoomOut();
    operations.onclickOrigSize();
    operations.onclickFitWindow();

    expect(dwtObject.RotateLeft).not.toHaveBeenCalled();
    expect(dwtObject.Crop).not.toHaveBeenCalled();
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      errorMessages.documentRequired,
    );
  });

  it("initializes the viewer, registers DWT events, and handles image-buffer changes", async () => {
    const registeredEvents = new Map<string, (...args: unknown[]) => void>();
    const viewerEvents = new Map<string, (...args: unknown[]) => void>();
    const thumbnailEvents = new Map<string, (...args: unknown[]) => void>();
    const thumbnail = {
      background: "#cccccc",
      show: jest.fn(),
      updateViewMode: jest.fn(),
      on: jest.fn((name: string, handler: (...args: unknown[]) => void) =>
        thumbnailEvents.set(name, handler),
      ),
    };
    const viewer = {
      bind: jest.fn(),
      createThumbnailViewer: jest.fn(() => thumbnail),
      off: jest.fn(),
      on: jest.fn((name: string, handler: (...args: unknown[]) => void) =>
        viewerEvents.set(name, handler),
      ),
      show: jest.fn(),
      fitWindow: jest.fn(),
      zoom: 1,
      background: "#cccccc",
      cursor: "",
    };
    const registerEvent = jest.fn(
      (name: string, handler: (...args: unknown[]) => void) =>
        registeredEvents.set(name, handler),
    );
    const instance = {
      ErrorCode: 0,
      ErrorString: "",
      HowManyImagesInBuffer: 3,
      CurrentImageIndexInBuffer: 1,
      Viewer: viewer,
      RegisterEvent: registerEvent,
      CloseSource: jest.fn(),
      RemoveAllImages: jest.fn(() => true),
      Crop: jest.fn(),
      SetSelectedImageArea: jest.fn(),
      isUsingActiveX: jest.fn(() => false),
    };
    const devices: Device[] = [
      {
        deviceId: "1",
        name: "scanner-1",
        label: "Scanner 1",
        deviceInfo: {
          name: "scanner-1",
          displayName: "Scanner 1",
          deviceType: 0 as DwtDevice["deviceType"],
        },
      },
      {
        deviceId: "2",
        name: "scanner-2",
        label: "Scanner 2",
        deviceInfo: { name: "scanner-2", displayName: "Scanner 2", deviceType: 0 as DwtDevice["deviceType"] },
      },
    ];

    jest.spyOn(service, "init").mockImplementation((onReady) =>
      onReady(instance as unknown as WebTwain),
    );
    jest.spyOn(service, "getDevices").mockResolvedValue(devices);
    const selectADevice = jest
      .spyOn(service, "selectADevice")
      .mockResolvedValue(true);

    operations.onPageInit(jest.fn());

    await waitFor(() => {
      expect(selectADevice).toHaveBeenCalledWith("scanner-1");
    });
    expect(viewer.bind).toHaveBeenCalledWith(document.getElementById("viewer"));
    expect(thumbnail.show).toHaveBeenCalled();
    expect((document.getElementById("fileType") as HTMLSelectElement).value).toBe(
      "pdf",
    );
    expect((document.getElementById("AllPages") as HTMLInputElement).checked).toBe(
      true,
    );
    expect(registerEvent).toHaveBeenCalledWith(
      "OnBufferChanged",
      expect.any(Function),
    );

    instance.CurrentImageIndexInBuffer = 0;
    registeredEvents.get("OnPostTransfer")?.();
    expect(
      (document.getElementById("DW_CurrentImage") as HTMLInputElement).value,
    ).toBe("1");
    instance.CurrentImageIndexInBuffer = 2;
    registeredEvents.get("OnPostLoad")?.("sample.pdf", "sample.pdf", 4);
    expect(
      (document.getElementById("DW_CurrentImage") as HTMLInputElement).value,
    ).toBe("3");
    Reflect.set(operations, "editorShown", true);
    registeredEvents.get("CloseImageEditorUI")?.();
    expect(Reflect.get(operations, "editorShown")).toBe(false);

    thumbnailEvents.get("click")?.();
    thumbnailEvents.get("dragdone")?.();
    thumbnailEvents.get("keydown")?.();
    viewerEvents.get("wheel")?.();
    viewerEvents.get("OnPaintDone")?.();

    const pageAreaSelected = viewerEvents.get("pageAreaSelected");
    pageAreaSelected?.(0, [{ x: 2, y: 3, width: 4, height: 5 }]);
    operations.onclickCrop();
    expect(instance.Crop).toHaveBeenCalledWith(2, 2, 3, 6, 8);

    instance.isUsingActiveX.mockReturnValue(true);
    pageAreaSelected?.(0, [{ x: 1, y: 1, width: 2, height: 2 }]);
    operations.onclickCrop();
    expect(instance.SetSelectedImageArea).toHaveBeenCalledWith(2, 0, 0, 0, 0);

    viewerEvents.get("pageAreaUnselected")?.();
    operations.onclickCrop();
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "Please first select the area",
    );

    instance.HowManyImagesInBuffer = 0;
    registeredEvents.get("OnBufferChanged")?.();
    expect(
      (document.getElementById("DW_TotalImage") as HTMLInputElement).value,
    ).toBe("0");

    registeredEvents.get("OnPostAllTransfers")?.();
    expect(instance.CloseSource).toHaveBeenCalledTimes(1);
    expect(thumbnailEvents.has("click")).toBe(true);
  });

  it("downloads a sample document when the DWT initializes without scanners", async () => {
    const thumbnail = {
      background: "#cccccc",
      show: jest.fn(),
      updateViewMode: jest.fn(),
      on: jest.fn(),
    };
    const viewer = {
      bind: jest.fn(),
      createThumbnailViewer: jest.fn(() => thumbnail),
      off: jest.fn(),
      on: jest.fn(),
      show: jest.fn(),
      fitWindow: jest.fn(),
      zoom: 1,
      background: "#cccccc",
      cursor: "",
    };
    const instance = {
      ErrorCode: 0,
      ErrorString: "",
      HowManyImagesInBuffer: 0,
      CurrentImageIndexInBuffer: 0,
      Viewer: viewer,
      RegisterEvent: jest.fn(),
      HTTPDownload: jest.fn(
        (
          _host: string,
          _path: string,
          onSuccess: () => void,
        ) => onSuccess(),
      ),
      CloseSource: jest.fn(),
    };

    jest.spyOn(service, "init").mockImplementation((onReady) =>
      onReady(instance as unknown as WebTwain),
    );
    jest.spyOn(service, "getDevices").mockResolvedValue([]);

    operations.onPageInit(jest.fn());

    await waitFor(() =>
      expect(instance.HTTPDownload).toHaveBeenCalledTimes(1),
    );
    expect((document.getElementById("btnScan") as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
      "Downloaded image:",
    );
  });

  it("reports a sample-document download failure", async () => {
    Object.defineProperty(globalThis, "Dynamsoft", {
      configurable: true,
      writable: true,
      value: {
        DWT: {
          EnumDWT_ImageType: imageTypes,
          JSVersion: "18.5.0",
          ServerVersionInfo: "18.5.0",
          ServerMacVersionInfo: "18.5.0",
          ServerLinuxVersionInfo: "18.5.0",
        },
        Lib: { detect: { ssl: true } },
      },
    });
    const thumbnail = {
      background: "#cccccc",
      show: jest.fn(),
      updateViewMode: jest.fn(),
      on: jest.fn(),
    };
    const viewer = {
      bind: jest.fn(),
      createThumbnailViewer: jest.fn(() => thumbnail),
      off: jest.fn(),
      on: jest.fn(),
      show: jest.fn(),
      fitWindow: jest.fn(),
      zoom: 1,
      background: "#cccccc",
      cursor: "",
    };
    const instance = {
      ErrorCode: 0,
      ErrorString: "",
      HowManyImagesInBuffer: 0,
      CurrentImageIndexInBuffer: 0,
      Viewer: viewer,
      RegisterEvent: jest.fn(),
      HTTPDownload: jest.fn(
        (
          _host: string,
          _path: string,
          _onSuccess: () => void,
          onFailure: (errorCode: number, errorString: string) => void,
        ) => onFailure(-1, "sample download failed"),
      ),
      CloseSource: jest.fn(),
    };

    jest.spyOn(service, "init").mockImplementation((onReady) =>
      onReady(instance as unknown as WebTwain),
    );
    jest.spyOn(service, "getDevices").mockResolvedValue([]);

    operations.onPageInit(jest.fn());

    await waitFor(() =>
      expect(document.getElementById("DWTemessage")?.innerHTML).toContain(
        "sample download failed",
      ),
    );
    expect(Reflect.get(instance, "IfSSL")).toBe(true);
    expect(Reflect.get(instance, "HTTPPort")).toBe(
      Number(location.port) || 443,
    );
    expect(instance.HTTPDownload).toHaveBeenCalledWith(
      location.hostname,
      expect.stringContaining("DynamsoftSample.pdf"),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it("applies responsive styles across supported screen sizes", () => {
    const viewports = [
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1600, height: 900 },
      { width: 1440, height: 900 },
      { width: 1600, height: 1200 },
      { width: 1680, height: 1050 },
      { width: 1920, height: 1080 },
      { width: 1400, height: 1050 },
      { width: 2048, height: 1152 },
      { width: 1920, height: 1200 },
      { width: 1392, height: 1344 },
      { width: 1920, height: 1440 },
      { width: 3840, height: 1080 },
      { width: 3800, height: 2200 },
      { width: 3200, height: 1500 },
      { width: 5000, height: 2000 },
    ];

    viewports.forEach((viewport, index) => {
      Object.defineProperty(globalThis, "screen", {
        configurable: true,
        writable: true,
        value: viewport,
      });
      const currentOperations = new DwtUIOperations(`viewer-${index}`);
      const currentService = Reflect.get(
        currentOperations,
        "dwtService",
      ) as DwtService;
      jest.spyOn(currentService, "init").mockImplementation(() => {});

      currentOperations.onPageInit(jest.fn());

      expect(document.querySelectorAll("style").length).toBe(index + 1);
      currentOperations.destroy();
    });
  });

  it("initializes legacy Windows controls and hides unsupported Linux actions", () => {
    const previous = {
      bIE: browserInfo.bIE, bWin64: browserInfo.bWin64,
      bLinux: browserInfo.bLinux, bChromeOS: browserInfo.bChromeOS,
    };
    const oldCreateStyleSheet = Object.getOwnPropertyDescriptor(document, "createStyleSheet");
    try {
      browserInfo.bIE = true;
      browserInfo.bWin64 = true;
      browserInfo.bLinux = true;
      browserInfo.bChromeOS = false;
      document.body.insertAdjacentHTML("beforeend", '<a id="samplesource64bit"></a><a id="samplesource32bit"></a><button id="btnLoad"></button>');
      const sheet = { cssText: "" };
      Object.defineProperty(document, "createStyleSheet", { configurable: true, value: jest.fn(() => sheet) });
      const init = jest.spyOn(service, "init").mockImplementation(() => {});

      operations.onPageInit(jest.fn());

      expect((document.getElementById("samplesource64bit") as HTMLElement).style.display).toBe("inline");
      expect((document.getElementById("samplesource32bit") as HTMLElement).style.display).toBe("none");
      expect((document.getElementById("btnLoad") as HTMLElement).style.display).toBe("none");
      expect((document.getElementById("btnSave") as HTMLElement).style.display).toBe("none");
      expect(sheet.cssText).toContain(".ds-dwt-content");
      expect(init).toHaveBeenCalled();
    } finally {
      Object.assign(browserInfo, previous);
      if (oldCreateStyleSheet) Object.defineProperty(document, "createStyleSheet", oldCreateStyleSheet);
      else Reflect.deleteProperty(document, "createStyleSheet");
    }
  });

  it.each([
    [{ message: "product key is not for version 19" }, /product key is not for version/i],
    ["license string is invalid", /couldn't verify the scanner license/i],
    [{ code: -2808 }, /license has expired/i],
    ["24-hour Temporary license expired", /license has expired/i],
    [{ code: -2800 }, /service has been installed/i],
    [new Error("offline"), /couldn't connect to the scanner service/i],
  ])("reports initialization issue %p", async (error, expectedMessage) => {
    const init = jest.spyOn(service, "init").mockImplementation((_ready, onError) => onError(error));
    const status = jest.fn();
    operations.onPageInit(status);

    expect(status).toHaveBeenCalledWith(false, expect.stringMatching(expectedMessage));
    expect(document.getElementById("DWTemessage")?.textContent).toMatch(expectedMessage);
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("reports missing and mismatched DWT service versions", () => {
    const dynamic = Reflect.get(globalThis, "Dynamsoft") as { DWT: Record<string, unknown> };
    const validShape = { Viewer: { bind: jest.fn(), createThumbnailViewer: jest.fn(), show: jest.fn(), on: jest.fn() } } as unknown as WebTwain;
    const reportMissing = jest.fn();
    dynamic.DWT.ServerVersionInfo = "";
    dynamic.DWT.ServerMacVersionInfo = "";
    dynamic.DWT.ServerLinuxVersionInfo = "";
    jest.spyOn(service, "init").mockImplementation((ready) => ready(validShape));
    operations.onPageInit(reportMissing);
    expect(reportMissing).toHaveBeenCalledWith(false, expect.stringContaining("Could not verify"));

    dynamic.DWT.ServerVersionInfo = "18.6.0";
    dynamic.DWT.ServerMacVersionInfo = "18.6.0";
    dynamic.DWT.ServerLinuxVersionInfo = "18.6.0";
    const reportMismatch = jest.fn();
    jest.spyOn(service, "init").mockImplementation((ready) => ready(validShape));
    operations.onPageInit(reportMismatch);
    expect(reportMismatch).toHaveBeenCalledWith(false, expect.stringContaining("incompatible"));
  });

  it("initializes a scanner, wires DWT events, handles crop selection, and updates the buffer", async () => {
    expect(operations.getContainerId()).toBe("viewer");
    const thumbEvents = new Map<string, (...args: unknown[]) => void>();
    const viewerEvents = new Map<string, (...args: unknown[]) => void>();
    const makeThumbnail = () => ({
      background: "#ddd", show: jest.fn(), on: jest.fn((event: string, callback: (...args: unknown[]) => void) => thumbEvents.set(event, callback)),
      updateViewMode: jest.fn(),
    });
    const viewer = {
      bind: jest.fn(), createThumbnailViewer: jest.fn(makeThumbnail), off: jest.fn(), on: jest.fn((event: string, callback: (...args: unknown[]) => void) => viewerEvents.set(event, callback)),
      show: jest.fn(), fitWindow: jest.fn(), zoom: 1, background: "", cursor: "",
    };
    const registered = new Map<string, (...args: unknown[]) => void>();
    const instance = {
      ErrorCode: 0, ErrorString: "", HowManyImagesInBuffer: 1, CurrentImageIndexInBuffer: 0,
      Viewer: viewer, RegisterEvent: jest.fn((name: string, callback: (...args: unknown[]) => void) => registered.set(name, callback)),
      CloseSource: jest.fn(), RemoveAllImages: jest.fn().mockReturnValue(true), Crop: jest.fn(),
      isUsingActiveX: jest.fn().mockReturnValue(false),
    };
    jest.spyOn(service, "init").mockImplementation((ready) => ready(instance as unknown as WebTwain));
    jest.spyOn(service, "getDevices").mockResolvedValue([
      { deviceId: "1", name: "Scanner A", label: "Scanner A", deviceInfo: { displayName: "Scanner A" } as never },
      { deviceId: "2", name: "Scanner B", label: "Scanner B", deviceInfo: { displayName: "Scanner B" } as never },
    ]);
    jest.spyOn(service, "selectADevice").mockResolvedValue(true);
    const status = jest.fn();

    operations.onPageInit(status);
    await waitFor(() => expect(status).toHaveBeenCalledWith(true));
    expect(document.querySelector<HTMLSelectElement>("#fileType")?.options).toHaveLength(5);
    expect(document.querySelector<HTMLSelectElement>("#source")?.options).toHaveLength(2);
    expect(registered.has("OnBufferChanged")).toBe(true);
    expect(viewerEvents.has("pageAreaSelected")).toBe(true);

    viewerEvents.get("pageAreaSelected")?.(0, [{ x: 2, y: 3, width: 20, height: 30 }]);
    operations.onclickCrop();
    expect(instance.Crop).toHaveBeenCalledWith(0, 2, 3, 22, 33);
    expect((document.getElementById("btnCrop") as HTMLElement).style.display).toBe("none");

    registered.get("OnBufferChanged")?.();
    expect((document.getElementById("DW_TotalImage") as HTMLInputElement).value).toBe("1");
    thumbEvents.get("click")?.();
    expect(document.getElementById("DW_CurrentImage")).not.toBeNull();
  });
});
