// The same source can be built with Xcode's SDK or cross-linked with Zig.
#ifdef CROSS_LINK
#import "Interfaces.h"
#else
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#endif

static NSWindow *window;
static WKWebView *editor;
static NSURL *page;

@interface Studio : NSObject <NSApplicationDelegate, WKUIDelegate, WKScriptMessageHandler, WKNavigationDelegate>
@end

@implementation Studio
- (void)applicationDidFinishLaunching:(id)note {
    NSRect frame = {{0, 0}, {1280, 780}};
    window = [[NSWindow alloc] initWithContentRect:frame
        styleMask:15 backing:2 defer:NO];
    [window setReleasedWhenClosed:NO];
    [window setTitle:@"Instrumental"];
    [window setMinSize:(NSSize){720, 550}];
    [window center];

    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [[config userContentController] addScriptMessageHandler:self name:@"savePNG"];
    editor = [[WKWebView alloc] initWithFrame:frame configuration:config];
    [editor setUIDelegate:self];
    [editor setNavigationDelegate:self];
    [window setContentView:editor];
    page = [[NSBundle mainBundle] URLForResource:@"Instrumental" withExtension:@"html"];
    [editor loadFileURL:page allowingReadAccessToURL:page];
    [window makeKeyAndOrderFront:nil];
    [[NSApplication sharedApplication] activateIgnoringOtherApps:YES];
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    NSURL *url = [[action request] URL];
    BOOL local = [url isFileURL] && [[url path] isEqual:[page path]];
    reply(local ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webView:(WKWebView *)webView runOpenPanelWithParameters:(WKOpenPanelParameters *)parameters
    initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray *))reply {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    [panel setAllowsMultipleSelection:NO];
    [panel beginSheetModalForWindow:window completionHandler:^(NSModalResponse result) {
        reply(result == NSModalResponseOK ? [panel URLs] : nil);
    }];
}

- (void)userContentController:(WKUserContentController *)controller
    didReceiveScriptMessage:(WKScriptMessage *)message {
    if (![[message frameInfo] isMainFrame] || ![[message body] isKindOfClass:[NSString class]]) return;
    NSData *png = [[NSData alloc] initWithBase64EncodedString:[message body] options:0];
    if (!png) return;
    NSSavePanel *panel = [NSSavePanel savePanel];
    [panel setNameFieldStringValue:@"Instrumental.png"];
    [panel beginSheetModalForWindow:window completionHandler:^(NSModalResponse result) {
        if (result != NSModalResponseOK) return;
        NSError *error = nil;
        if (![png writeToURL:[panel URL] options:1 error:&error] && error)
            [[NSApplication sharedApplication] presentError:error];
    }];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)app {
    return YES;
}
@end

static NSMenu *submenu(NSMenu *bar, NSString *title) {
    NSMenuItem *item = [bar addItemWithTitle:title action:NULL keyEquivalent:@""];
    NSMenu *menu = [[NSMenu alloc] initWithTitle:title];
    [item setSubmenu:menu];
    return menu;
}

int main(void) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:0];
        static Studio *delegate;
        delegate = [Studio new];
        [app setDelegate:delegate];
        NSMenu *bar = [NSMenu new];
        NSMenu *main = submenu(bar, @"Instrumental");
        [main addItemWithTitle:@"Hide Instrumental" action:@selector(hide:) keyEquivalent:@"h"];
        [main addItemWithTitle:@"Quit Instrumental" action:@selector(terminate:) keyEquivalent:@"q"];
        NSMenu *edit = submenu(bar, @"Edit");
        [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
        [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
        [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
        [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
        NSMenu *windows = submenu(bar, @"Window");
        [windows addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
        [windows addItemWithTitle:@"Close" action:@selector(performClose:) keyEquivalent:@"w"];
        [app setMainMenu:bar];
        [app run];
    }
    return 0;
}
