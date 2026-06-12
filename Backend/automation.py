#!/usr/bin/env python3
"""
JARVIS Automation Agent v2
Handles: Gmail, WhatsApp Web, Volume, Screenshot, Media, System Info, Typing
Called by Node.js backend via child_process with base64-encoded JSON payload.
"""

import sys
import json
import os
import time
import base64
import argparse
import subprocess

# ──────────────────────────────────────────────
#  CHROME PROFILE — persistent login for Gmail & WhatsApp
# ──────────────────────────────────────────────
CHROME_PROFILE = os.path.join(os.environ.get('LOCALAPPDATA', os.path.expanduser('~')), 'JARVIS_Chrome_Profile')

def get_driver(headless=False):
    from selenium import webdriver
    from selenium.webdriver.chrome.options import Options
    from selenium.webdriver.chrome.service import Service
    from webdriver_manager.chrome import ChromeDriverManager

    opts = Options()
    opts.add_argument(f'--user-data-dir={CHROME_PROFILE}')
    opts.add_argument('--profile-directory=Default')
    opts.add_argument('--no-sandbox')
    opts.add_argument('--disable-dev-shm-usage')
    opts.add_argument('--disable-gpu')
    opts.add_experimental_option('excludeSwitches', ['enable-logging'])
    if headless:
        opts.add_argument('--headless=new')

    service = Service(ChromeDriverManager().install())
    return webdriver.Chrome(service=service, options=opts)


# ──────────────────────────────────────────────
#  GMAIL — Compose & Send
# ──────────────────────────────────────────────
def send_gmail(to, subject, body):
    from selenium.webdriver.common.by import By
    from selenium.webdriver.common.keys import Keys
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.webdriver.support import expected_conditions as EC

    driver = get_driver()
    wait = WebDriverWait(driver, 25)

    try:
        driver.get('https://mail.google.com')
        time.sleep(4)

        # Click Compose button
        compose = wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, '[gh="cm"]')))
        compose.click()
        time.sleep(2)

        # To field
        to_field = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, '[name="to"]')))
        to_field.clear()
        to_field.send_keys(to)
        to_field.send_keys(Keys.TAB)
        time.sleep(0.5)

        # Subject field
        subj_field = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, '[name="subjectbox"]')))
        subj_field.clear()
        subj_field.send_keys(subject)
        time.sleep(0.3)

        # Body
        body_field = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, 'div[aria-label="Message Body"]')))
        body_field.click()
        # Use pyperclip for reliable pasting of long text
        try:
            import pyperclip
            pyperclip.copy(body)
            body_field.send_keys(Keys.CONTROL, 'v')
        except Exception:
            body_field.send_keys(body)
        time.sleep(0.5)

        # Send — try CSS first, fallback to keyboard shortcut
        try:
            send_btn = driver.find_element(By.CSS_SELECTOR, '[data-tooltip*="Send"]')
            send_btn.click()
        except Exception:
            body_field.send_keys(Keys.CONTROL, Keys.RETURN)

        time.sleep(3)
        driver.quit()
        return {"success": True, "message": f"Email sent to {to} with subject '{subject}'."}
    except Exception as e:
        try: driver.quit()
        except: pass
        return {"success": False, "message": f"Gmail automation failed: {str(e)}"}


# ──────────────────────────────────────────────
#  WHATSAPP WEB — Send Message
# ──────────────────────────────────────────────
def send_whatsapp(contact, message):
    from selenium.webdriver.common.by import By
    from selenium.webdriver.common.keys import Keys
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.webdriver.support import expected_conditions as EC

    driver = get_driver()
    wait = WebDriverWait(driver, 35)

    try:
        driver.get('https://web.whatsapp.com')
        time.sleep(6)  # allow time for QR scan on first run

        # Search box
        search = wait.until(EC.presence_of_element_located(
            (By.XPATH, '//div[@contenteditable="true"][@data-tab="3"]')
        ))
        search.click()
        search.clear()
        search.send_keys(contact)
        time.sleep(2)

        # Click first matching contact
        first = wait.until(EC.element_to_be_clickable(
            (By.XPATH, f'//span[@title="{contact}"]')
        ))
        first.click()
        time.sleep(1.5)

        # Message input box
        msg_box = wait.until(EC.presence_of_element_located(
            (By.XPATH, '//div[@contenteditable="true"][@data-tab="10"]')
        ))
        msg_box.click()
        try:
            import pyperclip
            pyperclip.copy(message)
            msg_box.send_keys(Keys.CONTROL, 'v')
        except Exception:
            msg_box.send_keys(message)
        time.sleep(0.5)
        msg_box.send_keys(Keys.RETURN)
        time.sleep(2)

        driver.quit()
        return {"success": True, "message": f"WhatsApp message sent to {contact}."}
    except Exception as e:
        try: driver.quit()
        except: pass
        return {"success": False, "message": f"WhatsApp automation failed: {str(e)}"}


# ──────────────────────────────────────────────
#  VOLUME — Set System Volume
# ──────────────────────────────────────────────
def set_volume(level):
    try:
        from ctypes import cast, POINTER
        from comtypes import CLSCTX_ALL
        from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume

        level = max(0, min(100, int(level)))
        devices = AudioUtilities.GetSpeakers()
        interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
        volume = cast(interface, POINTER(IAudioEndpointVolume))
        volume.SetMasterVolumeLevelScalar(level / 100.0, None)
        return {"success": True, "message": f"Volume set to {level}%."}
    except Exception as e:
        return {"success": False, "message": f"Failed to set volume: {str(e)}"}


# ──────────────────────────────────────────────
#  SCREENSHOT
# ──────────────────────────────────────────────
def take_screenshot():
    try:
        import pyautogui
        from datetime import datetime

        desktop = os.path.join(os.environ.get('USERPROFILE', os.path.expanduser('~')), 'Desktop')
        fname = f'JARVIS_{datetime.now().strftime("%Y%m%d_%H%M%S")}.png'
        fpath = os.path.join(desktop, fname)
        img = pyautogui.screenshot()
        img.save(fpath)
        return {"success": True, "message": f"Screenshot saved to Desktop as {fname}."}
    except Exception as e:
        return {"success": False, "message": f"Screenshot failed: {str(e)}"}


# ──────────────────────────────────────────────
#  MEDIA CONTROL
# ──────────────────────────────────────────────
def control_media(action):
    try:
        import pyautogui
        key_map = {
            'play_pause': 'playpause',
            'next': 'nexttrack',
            'previous': 'prevtrack',
            'stop': 'stop'
        }
        key = key_map.get(action, 'playpause')
        pyautogui.press(key)
        return {"success": True, "message": f"Media control '{action}' executed."}
    except Exception as e:
        return {"success": False, "message": f"Media control failed: {str(e)}"}


# ──────────────────────────────────────────────
#  SYSTEM INFO
# ──────────────────────────────────────────────
def get_system_info():
    try:
        import psutil

        cpu = psutil.cpu_percent(interval=1)
        ram = psutil.virtual_memory()
        disk = psutil.disk_usage('C:\\')
        battery = psutil.sensors_battery()

        bat_str = "No battery detected"
        if battery:
            status = "charging" if battery.power_plugged else "on battery"
            bat_str = f"{battery.percent:.0f}% ({status})"

        msg = (
            f"CPU usage is {cpu}%. "
            f"RAM: {ram.used // (1024**3)}GB used of {ram.total // (1024**3)}GB ({ram.percent}%). "
            f"Disk C: {disk.free // (1024**3)}GB free of {disk.total // (1024**3)}GB. "
            f"Battery: {bat_str}."
        )
        return {"success": True, "message": msg}
    except Exception as e:
        return {"success": False, "message": f"System info failed: {str(e)}"}


# ──────────────────────────────────────────────
#  TYPE TEXT
# ──────────────────────────────────────────────
def type_text(text):
    try:
        import pyautogui
        time.sleep(0.5)
        pyautogui.write(text, interval=0.03)
        return {"success": True, "message": f"Typed the requested text."}
    except Exception as e:
        return {"success": False, "message": f"Type text failed: {str(e)}"}


# ──────────────────────────────────────────────
#  ENTRY POINT — receives base64 JSON payload
# ──────────────────────────────────────────────
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--payload', required=True, help='Base64-encoded JSON payload')
    args = parser.parse_args()

    try:
        payload = json.loads(base64.b64decode(args.payload).decode('utf-8'))
    except Exception as e:
        print(json.dumps({"success": False, "message": f"Invalid payload: {str(e)}"}))
        sys.exit(1)

    action = payload.get('action', '')

    if action == 'send_gmail':
        result = send_gmail(payload.get('to', ''), payload.get('subject', ''), payload.get('body', ''))
    elif action == 'send_whatsapp':
        result = send_whatsapp(payload.get('contact', ''), payload.get('message', ''))
    elif action == 'set_volume':
        result = set_volume(payload.get('level', 50))
    elif action == 'take_screenshot':
        result = take_screenshot()
    elif action == 'control_media':
        result = control_media(payload.get('media_action', 'play_pause'))
    elif action == 'get_system_info':
        result = get_system_info()
    elif action == 'type_text':
        result = type_text(payload.get('text', ''))
    else:
        result = {"success": False, "message": f"Unknown action: {action}"}

    print(json.dumps(result))
