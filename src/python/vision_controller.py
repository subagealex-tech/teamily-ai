import cv2
import mediapipe as mp
import pyautogui
import math
import threading
import time
import requests
import sys
import os

# Prevent PyAutoGUI fail-safe triggers
pyautogui.FAILSAFE = False

# Next.js backend URL for dispatching gesture events
BACKEND_URL = os.environ.get("JARVIS_BACKEND_URL", "http://localhost:3000")
GESTURE_ENDPOINT = f"{BACKEND_URL}/api/vision/gesture"


class JarvisVisionController:
    def __init__(self):
        self.mp_hands = mp.solutions.hands
        self.hands = self.mp_hands.Hands(
            max_num_hands=1,
            min_detection_confidence=0.7,
            min_tracking_confidence=0.7
        )
        self.mp_draw = mp.solutions.drawing_utils
        self.screen_w, self.screen_h = pyautogui.size()
        self.running = False
        self.thread = None
        self.last_gesture_time = 0
        self.gesture_cooldown = 1.0  # seconds between same gestures
        self.wake_hold_start = None
        self.wake_hold_duration = 1.0  # seconds to hold open palm for wake

    def get_distance(self, p1, p2):
        return math.hypot(p2.x - p1.x, p2.y - p1.y)

    def fingers_up(self, hand_landmarks):
        """Return list of booleans: thumb, index, middle, ring, pinky up/down."""
        tips = [4, 8, 12, 16, 20]
        pip = [3, 6, 10, 14, 18]
        up = []
        # Thumb: compare x (horizontal) since it points sideways
        if hand_landmarks.landmark[tips[0]].x < hand_landmarks.landmark[pip[0]].x:
            up.append(True)
        else:
            up.append(False)
        # Other fingers: compare y (tip above pip means up)
        for i in range(1, 5):
            if hand_landmarks.landmark[tips[i]].y < hand_landmarks.landmark[pip[i]].y:
                up.append(True)
            else:
                up.append(False)
        return up

    def is_open_palm(self, hand_landmarks):
        fingers = self.fingers_up(hand_landmarks)
        return all(fingers)

    def send_gesture(self, gesture, data=None):
        """Send gesture event to Next.js backend."""
        payload = {
            "gesture": gesture,
            "timestamp": time.time(),
            "data": data or {},
        }
        try:
            requests.post(GESTURE_ENDPOINT, json=payload, timeout=1.0)
        except Exception:
            pass  # Backend may not be running; continue anyway

    def start(self):
        self.running = True
        self.thread = threading.Thread(target=self._loop, daemon=True)
        self.thread.start()
        print("[Jarvis Vision] Controller started")

    def stop(self):
        self.running = False
        if self.thread:
            self.thread.join(timeout=2.0)
        print("[Jarvis Vision] Controller stopped")

    def _loop(self):
        cap = cv2.VideoCapture(0)
        if not cap.isOpened():
            print("[Jarvis Vision] Could not open webcam")
            self.running = False
            return

        try:
            while self.running:
                success, frame = cap.read()
                if not success:
                    continue

                frame = cv2.flip(frame, 1)  # Mirror camera view
                h, w, _ = frame.shape
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                results = self.hands.process(rgb_frame)

                if results.multi_hand_landmarks:
                    for hand_landmarks in results.multi_hand_landmarks:
                        self.mp_draw.draw_landmarks(
                            frame, hand_landmarks, self.mp_hands.HAND_CONNECTIONS
                        )

                        # Key landmarks
                        index_tip = hand_landmarks.landmark[8]
                        thumb_tip = hand_landmarks.landmark[4]
                        middle_tip = hand_landmarks.landmark[12]

                        # 1. Mouse Tracking (Index Finger position)
                        cursor_x = int(index_tip.x * self.screen_w)
                        cursor_y = int(index_tip.y * self.screen_h)
                        pyautogui.moveTo(cursor_x, cursor_y, _pause=False)

                        # 2. Left Click Gesture (Index + Thumb Pinch)
                        if self.get_distance(index_tip, thumb_tip) < 0.04:
                            now = time.time()
                            if now - self.last_gesture_time > self.gesture_cooldown:
                                pyautogui.click()
                                self.last_gesture_time = now
                                self.send_gesture("left_click", {
                                    "x": cursor_x,
                                    "y": cursor_y,
                                })

                        # 3. Right Click Gesture (Middle + Thumb Pinch)
                        if self.get_distance(middle_tip, thumb_tip) < 0.04:
                            now = time.time()
                            if now - self.last_gesture_time > self.gesture_cooldown:
                                pyautogui.rightClick()
                                self.last_gesture_time = now
                                self.send_gesture("right_click", {
                                    "x": cursor_x,
                                    "y": cursor_y,
                                })

                        # 4. Wake Jarvis (Open palm held static for 1 sec)
                        if self.is_open_palm(hand_landmarks):
                            if self.wake_hold_start is None:
                                self.wake_hold_start = time.time()
                            elif time.time() - self.wake_hold_start > self.wake_hold_duration:
                                now = time.time()
                                if now - self.last_gesture_time > self.gesture_cooldown:
                                    self.last_gesture_time = now
                                    self.send_gesture("wake_jarvis", {
                                        "x": cursor_x,
                                        "y": cursor_y,
                                    })
                                    self.wake_hold_start = None
                        else:
                            self.wake_hold_start = None

                        # 5. Scroll Page (Index + Middle extended, moving vertically)
                        fingers = self.fingers_up(hand_landmarks)
                        if fingers[1] and fingers[2] and not fingers[3] and not fingers[4]:
                            self.send_gesture("scroll", {
                                "x": cursor_x,
                                "y": cursor_y,
                                "direction": "vertical",
                            })

                cv2.imshow("Jarvis Vision Core", frame)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break
        finally:
            cap.release()
            cv2.destroyAllWindows()
            self.running = False


_controller = JarvisVisionController()


def start_controller():
    _controller.start()


def stop_controller():
    _controller.stop()


def is_running():
    return _controller.running


if __name__ == "__main__":
    controller = JarvisVisionController()
    controller.start()
    try:
        while controller.running:
            time.sleep(0.5)
    except KeyboardInterrupt:
        controller.stop()
