import Capacitor
import GameKit
import UIKit

// Game Center for Pin Kings. The game (games/bowling/achievements.js) decides
// when an award is earned; this plugin only signs the player in and passes the
// award on to Game Center. The game calls it as the "GameCenter" plugin:
//
//   status()                      -> { signedIn, player }
//   report({ id, percent, quiet}) -> reports progress on one achievement (100 = earned)
//   show()                        -> opens the Game Center achievements page
@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise)
    ]

    // Sign in once, when the app starts. If the player is already signed in to
    // Game Center on the phone this is silent, apart from Apple's welcome banner.
    @objc override public func load() {
        DispatchQueue.main.async {
            GKLocalPlayer.local.authenticateHandler = { [weak self] viewController, error in
                if let viewController = viewController {
                    self?.bridge?.viewController?.present(viewController, animated: true)
                } else if let error = error {
                    CAPLog.print("Game Center sign-in: \(error.localizedDescription)")
                }
            }
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        let player = GKLocalPlayer.local
        call.resolve([
            "signedIn": player.isAuthenticated,
            "player": player.isAuthenticated ? player.gamePlayerID : ""
        ])
    }

    @objc func report(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated else {
            call.reject("Not signed in to Game Center")
            return
        }
        guard let id = call.getString("id"), !id.isEmpty else {
            call.reject("Missing achievement id")
            return
        }
        let achievement = GKAchievement(identifier: id)
        achievement.percentComplete = min(100, max(0, call.getDouble("percent") ?? 100))
        achievement.showsCompletionBanner = !(call.getBool("quiet") ?? false)
        GKAchievement.report([achievement]) { error in
            if let error = error {
                call.reject(error.localizedDescription)
            } else {
                call.resolve(["ok": true])
            }
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Not signed in to Game Center")
                return
            }
            GKAccessPoint.shared.trigger(state: .achievements) {}
            call.resolve()
        }
    }
}

// The app's web view, with the Game Center plugin added to it.
class PinKingsViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameCenterPlugin())
    }
}
