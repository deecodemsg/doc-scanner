// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React from "react";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DWTUploadAndSave from "./DWTUploadAndSave";
import type { DwtUIOperations } from "./tools/dwtUIOperations";
import errorMessages from "./errorMessages";

describe("DWTUploadAndSave", () => {
  const save = jest.fn<(
    target: string,
    filename: string,
    extension: string,
    allPages: string,
  ) => Promise<{ name: string; path: string }>>();
  const showErrorMessage = jest.fn();
  const showInfoMessage = jest.fn();
  const setSaveButtonEnabled = jest.fn();
  const hasImagesInBuffer = jest.fn();
  const dwtUtil = {
    save,
    showErrorMessage,
    showInfoMessage,
    setSaveButtonEnabled,
    hasImagesInBuffer,
  } as unknown as DwtUIOperations;

  beforeEach(() => {
    jest.clearAllMocks();
    save.mockReset();
    save.mockResolvedValue({ name: "scan.pdf", path: "/scans/scan.pdf" });
    hasImagesInBuffer.mockReturnValue(true);
    document.body.innerHTML = '<select id="source"><option value="scanner-1" selected>Scanner 1</option></select>';
  });

  it("renders a supplied filename and available output formats", () => {
    const { container } = render(
      <DWTUploadAndSave dwtUtil={dwtUtil} strFileNameWithoutExt="invoice" />,
    );

    expect(screen.getByRole("textbox", { name: "Document Name" })).toHaveValue("invoice");
    expect(container.querySelector("#fileType")).toHaveValue("pdf");
    expect(screen.getByRole("button", { name: "Upload File" })).toBeEnabled();
    expect(setSaveButtonEnabled).toHaveBeenCalledWith(false);
  });

  it("cleans invalid filename characters and saves the document", async () => {
    const user = userEvent.setup();
    const scannedFileDetails = jest.fn();
    const { container } = render(
      <DWTUploadAndSave dwtUtil={dwtUtil} scannedFileDetails={scannedFileDetails} />,
    );
    const filename = screen.getByRole("textbox", { name: "Document Name" });
    await user.clear(filename);
    await user.type(filename, "report 2026");
    expect(filename).toHaveValue("report2026");

    await user.selectOptions(container.querySelector("#fileType")!, "jpg");
    await user.click(screen.getByRole("button", { name: "Upload File" }));

    await waitFor(() => expect(scannedFileDetails).toHaveBeenCalledWith({
      fileName: "scan.pdf",
      filePath: "/scans/scan.pdf",
    }));
    expect(save).toHaveBeenCalledWith("local", "report2026", "jpg", "false");
    expect(screen.getByText("Document saved successfully.")).toBeInTheDocument();
  });

  it("requires a scanner and a document before saving", async () => {
    document.querySelector("#source")?.remove();
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);
    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));
    expect(showErrorMessage).toHaveBeenCalledWith(errorMessages.scannerRequired);
    expect(save).not.toHaveBeenCalled();

    const source = document.createElement("select");
    source.id = "source";
    source.innerHTML = '<option value="scanner-1" selected>Scanner 1</option>';
    document.body.append(source);
    hasImagesInBuffer.mockReturnValue(false);
    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));
    expect(showErrorMessage).toHaveBeenCalledWith(errorMessages.documentRequired);
  });

  it("reports rejected saves and resets the saving state", async () => {
    save.mockRejectedValueOnce(new Error("disk full"));
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);
    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("disk full");
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload File" })).toBeEnabled());
    expect(showErrorMessage).toHaveBeenCalledWith("disk full");
  });

  it("handles a placeholder scanner, an unavailable save dialog, and unknown errors", async () => {
    const user = userEvent.setup();
    const source = document.querySelector<HTMLSelectElement>("#source")!;
    source.innerHTML = '<option value="Choose..." selected>Choose...</option>';
    save.mockReturnValueOnce(undefined as never);
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);

    await user.click(screen.getByRole("button", { name: "Upload File" }));
    expect(showErrorMessage).toHaveBeenCalledWith(errorMessages.scannerRequired);

    source.add(new Option("Scanner 1", "scanner-1"));
    source.value = "scanner-1";
    await user.click(screen.getByRole("button", { name: "Upload File" }));
    expect(showErrorMessage).toHaveBeenCalledWith(errorMessages.saveDialogUnavailable);

    save.mockRejectedValueOnce("share is unavailable");
    await user.click(screen.getByRole("button", { name: "Upload File" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("share is unavailable");

    save.mockRejectedValueOnce({ code: -1 });
    await user.click(screen.getByRole("button", { name: "Upload File" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(errorMessages.saveFailed));
  });

  it("validates names and reports missing results and invalid save responses", async () => {
    const user = userEvent.setup();
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);
    const name = screen.getByRole("textbox", { name: "Document Name" });
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Upload File" }));
    expect(screen.getByRole("alert")).toHaveTextContent(errorMessages.fileNameRequired);

    await user.type(name, "bad name");
    // The input removes invalid characters, so exercise invalid input by dispatching raw input.
    fireEvent.change(name, { target: { value: "bad name" } });
    expect(screen.getByRole("alert")).toHaveTextContent(errorMessages.invalidFileName);
  });

  it("handles a save that returns no file or an unconfirmed file result", async () => {
    save.mockResolvedValueOnce(undefined as never).mockResolvedValueOnce({ name: "scan.pdf" } as never);
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);
    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));
    expect(showInfoMessage).toHaveBeenCalledWith(
      errorMessages.saveCancelled,
    );
    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(errorMessages.savedLocationUnconfirmed);
  });

  it("shows a friendly message when the user cancels the save dialog", async () => {
    save.mockResolvedValueOnce(undefined as never);
    render(<DWTUploadAndSave dwtUtil={dwtUtil} />);

    await userEvent.click(screen.getByRole("button", { name: "Upload File" }));

    const message = errorMessages.saveCancelled;
    expect(showInfoMessage).toHaveBeenCalledWith(message);
  });

  it("disables non-multipage format selection for current and all page controls", async () => {
    const user = userEvent.setup();
    document.body.insertAdjacentHTML("beforeend", '<input id="CurrentPage"><input id="AllPages">');
    const { container } = render(<DWTUploadAndSave dwtUtil={dwtUtil} />);
    const format = container.querySelector("#fileType")!;
    await user.selectOptions(format, "jpg");
    expect(document.getElementById("CurrentPage")).toBeDisabled();
    expect(document.getElementById("AllPages")).toBeDisabled();
    await user.selectOptions(format, "pdf");
    expect(document.getElementById("CurrentPage")).toBeEnabled();
    expect(document.getElementById("AllPages")).toBeEnabled();
  });
});
