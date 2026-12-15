import type {
  EncodingOption,
  ParseMode,
  ParsedDataset,
  SridCode,
} from "./types";

export type ParseRequest = {
  id: number;
  buffer: ArrayBuffer;
  encoding: EncodingOption;
  srid: SridCode | null;
  mode: ParseMode;
  fileName: string;
  fileBytes: number;
  allowAutoQuick: boolean;
};

export type ParseInput = Omit<ParseRequest, "id">;
export type ParseSettings = Pick<ParseInput, "encoding" | "srid" | "mode">;
export type ParseProgress = Omit<ParseProgressMessage, "id" | "status">;

export type ParseSuccess = {
  id: number;
  status: "success";
  dataset: ParsedDataset;
};

export type ParseErrorCode = "noShpLayer" | "parseFailed" | "invalidIndex" | "invalidCoordinates";

export class ParserFailure extends Error {
  readonly code: ParseErrorCode;
  readonly layer?: string;

  constructor(code: ParseErrorCode, layer?: string) {
    super(code);
    this.code = code;
    this.layer = layer;
  }
}

export type ParseProgressCode =
  | "unzipping"
  | "buildingLayers"
  | "parsingGeometry"
  | "reprojecting"
  | "parsingAttributes"
  | "layerComplete"
  | "summarizing"
  | "rendering";

export type ParseError = {
  id: number;
  status: "error";
  code: ParseErrorCode;
  layer?: string;
};

export type ParseProgressMessage = {
  id: number;
  status: "progress";
  code: ParseProgressCode;
  percent: number;
  currentLayer?: number;
  totalLayers?: number;
};

export type ParserWorkerMessage =
  | ParseSuccess
  | ParseError
  | ParseProgressMessage;
