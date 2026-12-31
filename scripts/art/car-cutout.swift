import Vision
import CoreImage
import Foundation
import AppKit
// cut in.jpg out.png : keep the largest foreground object, transparent elsewhere
let a = CommandLine.arguments
let ctx = CIContext()
for i in stride(from: 1, to: a.count - 1, by: 2) {
  autoreleasepool {
    guard let img = CIImage(contentsOf: URL(fileURLWithPath: a[i])) else { print("bad", a[i]); return }
    let h = VNImageRequestHandler(ciImage: img); let r = VNGenerateForegroundInstanceMaskRequest()
    do {
      try h.perform([r])
      guard let o = r.results?.first else { print("none", a[i]); return }
      var best = 0, bestN = -1
      let m = o.instanceMask; CVPixelBufferLockBaseAddress(m, .readOnly)
      let w = CVPixelBufferGetWidth(m), hh = CVPixelBufferGetHeight(m), bpr = CVPixelBufferGetBytesPerRow(m)
      let p = CVPixelBufferGetBaseAddress(m)!.assumingMemoryBound(to: UInt8.self)
      var c = [Int](repeating: 0, count: 256)
      for y in 0..<hh { for x in 0..<w { c[Int(p[y*bpr+x])] += 1 } }
      CVPixelBufferUnlockBaseAddress(m, .readOnly)
      for k in o.allInstances where c[k] > bestN { bestN = c[k]; best = k }
      let b = try o.generateMaskedImage(ofInstances: [best], from: h, croppedToInstancesExtent: true)
      let ci = CIImage(cvPixelBuffer: b)
      try ctx.writePNGRepresentation(of: ci, to: URL(fileURLWithPath: a[i+1]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
      print("ok", a[i], Int(ci.extent.width), Int(ci.extent.height), "of", o.allInstances.count)
    } catch { print("err", a[i], error) }
  }
}
