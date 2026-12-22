import ExpoModulesCore
import GameController

/// Reports the few keys Kirja has shortcuts for. The names are those of the browser.
public class KeyboardModule: Module {
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("KirjaKeyboard")
    Events("onKey")

    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(
        forName: .GCKeyboardDidConnect, object: nil, queue: .main
      ) { [weak self] _ in self?.listen() }
      DispatchQueue.main.async { self.listen() }
    }

    OnStopObserving {
      if let observer = self.observer { NotificationCenter.default.removeObserver(observer) }
      self.observer = nil
      DispatchQueue.main.async { GCKeyboard.coalesced?.keyboardInput?.keyChangedHandler = nil }
    }
  }

  private func listen() {
    GCKeyboard.coalesced?.keyboardInput?.keyChangedHandler = { [weak self] input, _, code, pressed in
      guard pressed, let key = Self.name(of: code, in: input) else { return }
      self?.sendEvent("onKey", ["key": key])
    }
  }

  private static func name(of code: GCKeyCode, in input: GCKeyboardInput) -> String? {
    let isDown = { (keys: [GCKeyCode]) in
      keys.contains { input.button(forKeyCode: $0)?.isPressed == true }
    }
    if isDown([.leftGUI, .rightGUI, .leftControl, .rightControl, .leftAlt, .rightAlt]) { return nil }
    let shift = isDown([.leftShift, .rightShift])
    switch code {
    case .leftArrow: return "ArrowLeft"
    case .rightArrow: return "ArrowRight"
    case .spacebar: return " "
    case .keyN: return shift ? nil : "n"
    case .keyT: return shift ? nil : "t"
    // Codes are places on the keyboard: the slash has its own key in English, not in German.
    case .slash: return shift ? nil : "/"
    case .seven: return shift ? "/" : nil
    default: return nil
    }
  }
}
