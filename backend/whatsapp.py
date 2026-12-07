import os, requests


def send_text(to, text):
    url = f"https://graph.facebook.com/{os.getenv('GRAPH_VERSION', 'v21.0')}/{os.getenv('WHATSAPP_PHONE_ID')}/messages"
    requests.post(url,
                  headers={"Authorization": f"Bearer {os.getenv('WHATSAPP_TOKEN')}"},
                  json={"messaging_product": "whatsapp", "to": to, "type": "text",
                        "text": {"body": text[:4000]}},
                  timeout=15)
