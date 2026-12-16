// VectaSonic Audio Unit. The render code is C++ (Engine/VSEngine.hpp); this class is the AUv3 shell around it.
#import <AudioToolbox/AudioToolbox.h>
#import <AVFoundation/AVFoundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface VSAudioUnit : AUAudioUnit

/// The four-character codes this unit is registered with (also in the extension's Info.plist).
+ (AudioComponentDescription)componentDescriptionForVectaSonic;

/// Vektur Sonic FX: the same unit as a music effect ('aumf'), with a stereo input it can draw (left = X, right = Y).
+ (AudioComponentDescription)componentDescriptionForVectaSonicFX;

/// Standalone app: audio from the microphone or an audio interface, any thread except the render thread.
- (void)pushInputLeft:(const float *)left right:(nullable const float *)right frames:(NSUInteger)frames sampleRate:(double)sampleRate;

/// Standalone app: start reading the Vektur Vortex link in this App Group (see VectaLink.h). Does nothing without the group.
- (void)startLinkWithAppGroup:(NSString *)group;
- (void)stopLink;

/// Buffers rendered as silence because an edit held the engine lock at that moment (diagnostics and tests).
@property (nonatomic, readonly) NSUInteger renderMisses;
/// YES while Vektur Vortex is writing to the link.
@property (nonatomic, readonly) BOOL linkConnected;

/// YES while Global > Input is drawing an external signal (with the scope buffer last taken).
@property (nonatomic, readonly) BOOL scopeExternal;

/// Called on the main thread when a layer switches to Audio input, so the standalone app can open the microphone.
@property (nonatomic, copy, nullable) void (^inputRequested)(void);

/// A message from the interface, in the same form the web engine takes (t: "p", "all", "tab", "script", ...).
/// Buffers arrive as base64 strings. Returns a reply for the interface, or nil. Main thread only.
- (nullable NSDictionary *)handleMessage:(NSDictionary *)message;

/// The newest scope buffer (14 x 1024 floats) as base64, or nil if nothing new since the last call. Main thread only.
- (nullable NSString *)takeScopeBase64;

/// Timeline position (in beats) and play state that go with the buffer last returned by takeScopeBase64.
@property (nonatomic, readonly) double scopeBeat;
@property (nonatomic, readonly) BOOL scopePlaying;

/// Events gathered on the audio thread since the last call: MIDI controllers, script run-time errors,
/// parameter changes made by the host, and the host tempo. Main thread only.
- (NSArray<NSDictionary *> *)takeEvents;

/// The interface's saved state (JSON), kept so the host can store and restore it.
@property (nonatomic, copy, nullable) NSString *interfaceState;

/// Called on the main thread when the host restores a state, so the interface can reload it.
@property (nonatomic, copy, nullable) void (^stateRestored)(NSString *json);

@end

NS_ASSUME_NONNULL_END
