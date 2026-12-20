import AVFoundation
import SwiftUI
import VisionKit

/// Scans the QR code the desktop shows under Settings → Direct Connect.
/// The code payload is the pairing link: `http://<address>:<port>/#<code>`.
struct QRScanner: UIViewControllerRepresentable {
    let onScan: (String) -> Void

    static var isSupported: Bool {
        DataScannerViewController.isSupported && DataScannerViewController.isAvailable
    }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        private let onScan: (String) -> Void
        private var found = false

        init(onScan: @escaping (String) -> Void) { self.onScan = onScan }

        func didRead(_ payload: String) {
            guard !found else { return }
            found = true
            onScan(payload)
        }

        func dataScanner(_ dataScanner: DataScannerViewController,
                         didAdd addedItems: Set<RecognizedItem>, allItems: Set<RecognizedItem>) {
            for item in addedItems {
                if case .barcode(let barcode) = item, let payload = barcode.payloadString {
                    didRead(payload)
                }
            }
        }

        func dataScanner(_ dataScanner: DataScannerViewController,
                         didUpdate updatedItems: Set<RecognizedItem>, allItems: Set<RecognizedItem>) {
            for item in updatedItems {
                if case .barcode(let barcode) = item, let payload = barcode.payloadString {
                    didRead(payload)
                }
            }
        }

        func dataScanner(_ dataScanner: DataScannerViewController,
                         didRemove removedItems: Set<RecognizedItem>, allItems: Set<RecognizedItem>) {}
    }

    func makeCoordinator() -> Coordinator { Coordinator(onScan: onScan) }

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let scanner = DataScannerViewController(recognizedDataTypes: [.barcode()],
                                                isPinchToZoomEnabled: true,
                                                isHighlightingEnabled: true)
        scanner.delegate = context.coordinator
        return scanner
    }

    func updateUIViewController(_ scanner: DataScannerViewController, context: Context) {
        guard !scanner.isScanning else { return }
        try? scanner.startScanning()
    }

    static func dismantleUIViewController(_ scanner: DataScannerViewController, coordinator: Coordinator) {
        if scanner.isScanning { scanner.stopScanning() }
    }
}
