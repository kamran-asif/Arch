import json
import logging
from kafka import KafkaConsumer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("AnalyticsService")

def start_analytics_consumer():
    logger.info("📊 Analytics Service listening to Kafka audit stream 'user.activity.audit'...")
    try:
        consumer = KafkaConsumer(
            'user.activity.audit',
            bootstrap_servers='localhost:9092',
            value_deserializer=lambda m: json.loads(m.decode('utf-8'))
        )
        for msg in consumer:
            logger.info(f"Logged telemetry metric: {msg.value}")
    except Exception as e:
        logger.warning(f"Analytics consumer offline or starting: {e}")

if __name__ == '__main__':
    start_analytics_consumer()
