// Minimal public API declarations for the two 64-bit Darwin targets.
// On a Mac use the Cocoa and WebKit headers supplied by the SDK instead.
#define NULL ((void *)0)
#define nil ((id)0)
#define YES ((BOOL)1)
#define NO ((BOOL)0)
#define NSModalResponseOK 1
#define WKNavigationActionPolicyAllow 1
#define WKNavigationActionPolicyCancel 0
#if defined(__arm64__)
typedef _Bool BOOL;
#else
typedef signed char BOOL;
#endif
typedef long NSModalResponse, WKNavigationActionPolicy;
typedef struct { double x, y; } NSPoint;
typedef struct { double width, height; } NSSize;
typedef struct { NSPoint origin; NSSize size; } NSRect;
@class NSString, NSURL, NSError, NSArray, WKOpenPanelParameters;
@protocol NSApplicationDelegate @end
@protocol WKUIDelegate @end
@protocol WKScriptMessageHandler @end
@protocol WKNavigationDelegate @end

__attribute__((objc_root_class))
@interface NSObject
+ (instancetype)alloc;
+ (instancetype)new;
+ (Class)class;
- (BOOL)isEqual:(id)other;
- (BOOL)isKindOfClass:(Class)type;
@end
@interface NSString : NSObject @end
@interface NSURL : NSObject
- (NSString *)path;
- (BOOL)isFileURL;
@end
@interface NSData : NSObject
- (instancetype)initWithBase64EncodedString:(NSString *)s options:(unsigned long)o;
- (BOOL)writeToURL:(NSURL *)url options:(unsigned long)o error:(NSError **)e;
@end
@interface NSBundle : NSObject
+ (instancetype)mainBundle;
- (NSURL *)URLForResource:(NSString *)s withExtension:(NSString *)ext;
@end
@interface NSWindow : NSObject
- (instancetype)initWithContentRect:(NSRect)frame styleMask:(unsigned long)s backing:(unsigned long)b defer:(BOOL)d;
- (void)setReleasedWhenClosed:(BOOL)b;
- (void)setTitle:(NSString *)s;
- (void)setMinSize:(NSSize)size;
- (void)center;
- (void)setContentView:(id)view;
- (void)makeKeyAndOrderFront:(id)sender;
@end
@interface NSSavePanel : NSWindow
+ (instancetype)savePanel;
- (void)setNameFieldStringValue:(NSString *)value;
- (void)beginSheetModalForWindow:(NSWindow *)window completionHandler:(void (^)(NSModalResponse))handler;
- (NSURL *)URL;
@end
@interface NSOpenPanel : NSSavePanel
+ (instancetype)openPanel;
- (void)setAllowsMultipleSelection:(BOOL)b;
- (NSArray *)URLs;
@end
@interface NSMenuItem : NSObject
- (void)setSubmenu:(id)menu;
@end
@interface NSMenu : NSObject
- (instancetype)initWithTitle:(NSString *)name;
- (NSMenuItem *)addItemWithTitle:(NSString *)s action:(SEL)a keyEquivalent:(NSString *)key;
@end
@interface NSApplication : NSObject
+ (instancetype)sharedApplication;
- (BOOL)setActivationPolicy:(long)p;
- (void)setDelegate:(id)d;
- (void)setMainMenu:(NSMenu *)m;
- (void)activateIgnoringOtherApps:(BOOL)b;
- (BOOL)presentError:(NSError *)e;
- (void)run;
@end
@interface WKUserContentController : NSObject
- (void)addScriptMessageHandler:(id)handler name:(NSString *)name;
@end
@interface WKWebViewConfiguration : NSObject
- (WKUserContentController *)userContentController;
@end
@interface WKFrameInfo : NSObject
- (BOOL)isMainFrame;
@end
@interface WKScriptMessage : NSObject
- (WKFrameInfo *)frameInfo;
- (id)body;
@end
@interface NSURLRequest : NSObject
- (NSURL *)URL;
@end
@interface WKNavigationAction : NSObject
- (NSURLRequest *)request;
@end
@interface WKWebView : NSObject
- (instancetype)initWithFrame:(NSRect)rect configuration:(WKWebViewConfiguration *)c;
- (void)setUIDelegate:(id)d;
- (void)setNavigationDelegate:(id)d;
- (id)loadFileURL:(NSURL *)url allowingReadAccessToURL:(NSURL *)root;
@end
