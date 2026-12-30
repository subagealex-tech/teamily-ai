'use client';

import { useState, useEffect } from 'react';

const Icons = {
  Eye: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7z" />
    </svg>
  ),
  EyeOff: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.88 9.88a3 3 0 114.242 4.242M12 12c-1.505 0-2.902.38-4.126 1.02" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  Play: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.169l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Stop: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
    </svg>
  ),
  Hand: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Mouse: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 004 0z" />
    </svg>
  ),
  Click: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 004 0z" />
    </svg>
  ),
  Wake: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
    </svg>
  ),
  Scroll: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
    </svg>
  ),
  Settings: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
};

export function VisionControlView() {
  const [running, setRunning] = useState(false);
  const [gestures, setGestures] = useState<Array<{ gesture: string; time: string; data: any }>>([]);
  const [status, setStatus] = useState<string>('idle');

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const checkStatus = async () => {
    try {
      const res = await fetch('/api/vision/status');
      const data = await res.json();
      setRunning(!!data.running);
    } catch {}
  };

  const startVision = async () => {
    setStatus('starting');
    try {
      const res = await fetch('/api/vision/start', { method: 'POST' });
      const data = await res.json();
      if (data.status === 'started' || data.status === 'already_running') {
        setRunning(true);
        setStatus('running');
      }
    } catch {
      setStatus('error');
    }
  };

  const stopVision = async () => {
    setStatus('stopping');
    try {
      const res = await fetch('/api/vision/stop', { method: 'POST' });
      const data = await res.json();
      setRunning(false);
      setStatus('stopped');
    } catch {
      setStatus('error');
    }
  };

  const clearGestures = () => setGestures([]);

  return (
    <div className="flex-1 flex flex-col p-6 md:p-8 overflow-y-auto">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Vision & Gesture Control</h2>
            <p className="text-muted-foreground">Real-time hand tracking with MediaPipe + OpenCV. Control your desktop and Jarvis with hand gestures.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-1 rounded text-xs font-medium ${running ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground'}`}>
              {running ? 'Active' : 'Stopped'}
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3 mb-6">
          <div className="bg-card border rounded-2xl p-5">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center mb-3">
              {Icons.Hand}
            </div>
            <h3 className="font-semibold mb-1">Hand Tracking</h3>
            <p className="text-sm text-muted-foreground">21 3D hand landmarks via MediaPipe</p>
          </div>
          <div className="bg-card border rounded-2xl p-5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-3">
              {Icons.Mouse}
            </div>
            <h3 className="font-semibold mb-1">Mouse Control</h3>
            <p className="text-sm text-muted-foreground">Index finger moves cursor</p>
          </div>
          <div className="bg-card border rounded-2xl p-5">
            <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center mb-3">
              {Icons.Wake}
            </div>
            <h3 className="font-semibold mb-1">Wake Jarvis</h3>
            <p className="text-sm text-muted-foreground">Open palm hold to trigger</p>
          </div>
        </div>

        <div className="bg-card border rounded-2xl p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">Controller</h3>
            <div className="flex gap-2">
              {running ? (
                <button onClick={stopVision} className="px-4 py-2 bg-destructive text-destructive-foreground rounded-xl hover:bg-destructive/90 transition-colors flex items-center gap-2">
                  {Icons.Stop} Stop
                </button>
              ) : (
                <button onClick={startVision} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors flex items-center gap-2">
                  {Icons.Play} Start Vision
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-muted/50 border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Left Click</span>
                <span className="text-xs text-muted-foreground">Pinch: Index (8) + Thumb (4)</span>
              </div>
              <div className="flex items-center gap-2">
                {Icons.Click}
                <span className="text-sm">Pinch index fingertip and thumb to left-click</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-muted/50 border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Right Click</span>
                <span className="text-xs text-muted-foreground">Pinch: Middle (12) + Thumb (4)</span>
              </div>
              <div className="flex items-center gap-2">
                {Icons.Click}
                <span className="text-sm">Pinch middle fingertip and thumb to right-click</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-muted/50 border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Wake Jarvis</span>
                <span className="text-xs text-muted-foreground">Hold open palm for 1 sec</span>
              </div>
              <div className="flex items-center gap-2">
                {Icons.Wake}
                <span className="text-sm">Hold open palm stationary to wake voice listening</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-muted/50 border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Scroll</span>
                <span className="text-xs text-muted-foreground">Index + Middle extended</span>
              </div>
              <div className="flex items-center gap-2">
                {Icons.Scroll}
                <span className="text-sm">Extend index and middle fingers to scroll</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card border rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">Gesture Events</h3>
            <button onClick={clearGestures} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>
          </div>
          <div className="max-h-64 overflow-y-auto space-y-2 text-xs font-mono">
            {gestures.length === 0 ? (
              <div className="text-muted-foreground text-center py-4">No gestures detected yet. Start the vision controller and show your hand to the camera.</div>
            ) : (
              gestures.map((g, i) => (
                <div key={i} className="flex justify-between p-2 rounded bg-muted/30 border border-border/30">
                  <span className="text-primary font-medium">{g.gesture}</span>
                  <span className="text-muted-foreground">{g.time}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-card border rounded-2xl p-5 mt-6">
          <h3 className="font-semibold mb-3">Setup</h3>
          <p className="text-sm text-muted-foreground mb-3">
            The vision controller runs as a Python background process using MediaPipe, OpenCV, and PyAutoGUI. It captures your webcam, detects hand landmarks, and maps gestures to system actions.
          </p>
          <div className="space-y-2">
            <div className="flex justify-between p-3 rounded-xl bg-muted/50 border text-xs">
              <span>Python:</span>
              <span className="font-mono">opencv-python, mediapipe, pyautogui, numpy, requests</span>
            </div>
            <div className="flex justify-between p-3 rounded-xl bg-muted/50 border text-xs">
              <span>Controller:</span>
              <span className="font-mono">src/python/vision_controller.py</span>
            </div>
            <div className="flex justify-between p-3 rounded-xl bg-muted/50 border text-xs">
              <span>Backend API:</span>
              <span className="font-mono">{'/api/vision/{start,stop,status,gesture}'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
