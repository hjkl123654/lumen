import Foundation
#if os(macOS)
import AppKit
import Vision

func sendMessage(_ dict: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: dict, options: []) else {
        return
    }
    let line = data.base64EncodedString() + "\n"
    if let out = line.data(using: .utf8) {
        FileHandle.standardOutput.write(out)
        fflush(stdout)
    }
}

func parseLangArg() -> String {
    let args = CommandLine.arguments
    var idx = 1
    while idx < args.count {
        if args[idx] == "--lang" && idx + 1 < args.count {
            let val = args[idx + 1].trimmingCharacters(in: .whitespacesAndNewlines)
            return val.isEmpty ? "auto" : val
        }
        idx += 1
    }
    return "auto"
}

func recognizeImage(at imagePath: String, requestedLang: String) -> (Bool, String) {
    guard let nsImage = NSImage(contentsOfFile: imagePath),
          let cgImage = nsImage.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        return (false, "Unable to decode image")
    }

    var recognizedLines: [String] = []
    var recognitionError: String? = nil

    let request = VNRecognizeTextRequest { req, err in
        if let err = err {
            recognitionError = err.localizedDescription
            return
        }
        guard let observations = req.results as? [VNRecognizedTextObservation] else {
            return
        }
        for obs in observations {
            if let top = obs.topCandidates(1).first {
                recognizedLines.append(top.string)
            }
        }
    }

    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true

    if requestedLang.lowercased() == "auto" {
        if #available(macOS 13.0, *) {
            request.automaticallyDetectsLanguage = true
        }
    } else {
        request.recognitionLanguages = [requestedLang]
    }

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    do {
        try handler.perform([request])
    } catch {
        return (false, error.localizedDescription)
    }

    if let errMsg = recognitionError {
        return (false, errMsg)
    }
    return (true, recognizedLines.joined(separator: "\n"))
}

let requestedLang = parseLangArg()
var availableLangs: [String] = []
if #available(macOS 12.0, *) {
    let probe = VNRecognizeTextRequest()
    probe.recognitionLevel = .accurate
    if let supported = try? probe.supportedRecognitionLanguages() {
        availableLangs = supported
    }
}

sendMessage([
    "ready": true,
    "lang": requestedLang,
    "available": availableLangs,
])

while let rawLine = readLine(strippingNewline: true) {
    let trimmed = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty { continue }
    guard let decoded = Data(base64Encoded: trimmed),
          let json = try? JSONSerialization.jsonObject(with: decoded) as? [String: Any],
          let id = json["id"] else {
        continue
    }

    guard let imagePath = json["path"] as? String, !imagePath.isEmpty else {
        sendMessage(["id": id, "ok": false, "error": "Missing image path"])
        continue
    }

    let (ok, payload) = recognizeImage(at: imagePath, requestedLang: requestedLang)
    if ok {
        sendMessage(["id": id, "ok": true, "text": payload])
    } else {
        sendMessage(["id": id, "ok": false, "error": payload])
    }
}
#else
let msg = ["ready": false, "error": "macOS Vision OCR is only supported on macOS"] as [String : Any]
if let data = try? JSONSerialization.data(withJSONObject: msg, options: []) {
    print(data.base64EncodedString())
    fflush(stdout)
}
#endif
