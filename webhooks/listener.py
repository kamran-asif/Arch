from flask import Flask, request, jsonify
import json
import logging
from kafka import KafkaProducer

app = Flask(__name__)
logging.basicConfig(level=logging.INFO)

try:
    producer = KafkaProducer(
        bootstrap_servers='localhost:9092',
        value_serializer=lambda v: json.dumps(v).encode('utf-8')
    )
except Exception:
    producer = None

@app.route('/api/webhooks/<source>', methods=['POST'])
def handle_webhook(source):
    # Supported sources: github, slack, jira, notion, gdrive
    payload = request.json or {}
    headers = dict(request.headers)
    
    logging.info(f"Received webhook event from source '{source}' (GitHub / Slack / Jira / Notion / Google Drive)")
    
    event_data = {
        "source": source,
        "payload": payload,
        "headers": headers
    }
    
    if producer:
        producer.send("webhook.events.raw", event_data)
        logging.info(f"Dispatched webhook payload to Kafka topic 'webhook.events.raw'")

    return jsonify({"status": "ACCEPTED", "source": source}), 202

if __name__ == '__main__':
    logging.info("🔗 Webhook Listener server running on port 8080 (GitHub, Slack, Jira, Notion, Google Drive)")
    app.run(port=8080)
