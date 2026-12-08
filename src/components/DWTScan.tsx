import React from "react";
import Dynamsoft from "dwt";
import { Component } from "react";
import { environment as defaultEnvironment } from "../environments/environment";
import { getSelectEl } from "./tools/common";
import { DwtUIOperations } from "./tools/dwtUIOperations";

interface Props {
  dwtUtil: DwtUIOperations;
  host?: string;
  onScannerChange?: () => void;
}

interface State {
  PixelType: string;
  Resolution: string;
}

export default class DWTScan extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      PixelType: Dynamsoft.DWT.EnumDWT_PixelType.TWPT_BW.toString(),
      Resolution: "200",
    };
  }
  componentDidMount() {
    this.props.dwtUtil.setScanButtonEnabled(false);
  }

  private handlePixelTypeChange(event: React.ChangeEvent<HTMLInputElement>) {
    const el = event.target;
    if (el.checked) {
      const nPixelType = parseInt(el.getAttribute("data-value") ?? "1");
      this.setState({ PixelType: nPixelType.toString() });
    }
  }

  render() {
    const HOST = defaultEnvironment.Dynamsoft.host;
    const { dwtUtil } = this.props;
    return (
      <div id="divScanner" className="divinput">
        <ul className="PCollapse">
          <li>
            <div className="divType">Scan Document</div>
            <div id="div_ScanImage" className="divTableStyle">
              <ul id="ulScaneImageHIDE">
                <li>
                  <label htmlFor="source">
                    <p>Select Scanner:</p>
                  </label>
                  <select
                    size={1}
                    id="source"
                    className="ds-scanner-select"
                    onChange={(e) => {
                      this.props.onScannerChange?.();
                      dwtUtil.handleDeviceChanged(e.target.value)
                    }}
                  />
                </li>
                <li id="divProductDetail">
                  <ul id="divTwainType">
                    <li>
                      Pixel Type:
                      <label htmlFor="BW" className="lblPixelType">
                        <input
                          type="radio"
                          id="BW"
                          checked={this.state.PixelType === Dynamsoft.DWT.EnumDWT_PixelType.TWPT_BW.toString()}
                          data-value={Dynamsoft.DWT.EnumDWT_PixelType.TWPT_BW}
                          onChange={(e) => this.handlePixelTypeChange(e)}
                        />
                        B&amp;W
                      </label>
                    </li>
                  </ul>
                </li>
                <li>
                  <input
                    id="btnScan"
                    className="btnScanGray btnScanActive"
                    type="button"
                    value="Scan"
                    onClick={() => {
                      const sourceEl = getSelectEl("source");
                      dwtUtil.acquireImage(sourceEl?.value, this.state);
                    }}
                  />
                  <a
                    id="btnLoad"
                    className="btnLoadAndSave ds-load-link"
                    onClick={() => dwtUtil.loadImage()}
                  >
                    Import Local Images &gt;
                  </a>
                </li>
              </ul>
              <div id="divNoScanners" className="ds-no-scanners">
                <a href="#" className="ClosetblLoadImage">
                  <img
                    className="imgClose"
                    src={HOST + "/assets/Images/Close.png"}
                    alt="Close tblLoadImage"
                  />
                </a>
                <img src={HOST + "/assets/Images/Warning.png"} alt="Warning" />
              </div>
            </div>
          </li>
        </ul>
      </div>
    );
  }
}
