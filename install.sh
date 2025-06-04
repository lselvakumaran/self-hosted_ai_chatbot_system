#!/bin/bash

# Self-Hosted AI Chatbot Installation Script
# Compatible with Ubuntu 22.04+

set -e

echo "🤖 Installing Self-Hosted AI Chatbot..."

# Check if running as root
if [[ $EUID -eq 0 ]]; then
   echo "❌ This script should not be run as root. Please run as a regular user with sudo privileges."
   exit 1
fi

# Update system
echo "📦 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Install system dependencies
echo "🔧 Installing system dependencies..."
sudo apt install -y \
    python3 \
    python3-pip \
    python3-venv \
    git \
    curl \
    wget \
    build-essential \
    cmake \
    pkg-config \
    libopenblas-dev \
    nginx \
    supervisor

# Create application directory
APP_DIR="/opt/ai-chatbot"
echo "📁 Creating application directory at $APP_DIR..."
sudo mkdir -p $APP_DIR
sudo chown $USER:$USER $APP_DIR

# Clone or copy application files
cd $APP_DIR

# Create Python virtual environment
echo "🐍 Creating Python virtual environment..."
python3 -m venv venv
source venv/bin/activate

# Install Python dependencies
echo "📚 Installing Python dependencies..."
pip install --upgrade pip
pip install -r backend/requirements.txt

# Create necessary directories
mkdir -p uploads models chroma_db static logs

# Download AI model
echo "🧠 Downloading AI model (Phi-2 GGUF)..."
MODEL_URL="https://huggingface.co/microsoft/phi-2-gguf/resolve/main/phi-2.Q4_K_M.gguf"
if [ ! -f "models/phi-2.Q4_K_M.gguf" ]; then
    wget -O models/phi-2.Q4_K_M.gguf "$MODEL_URL" || {
        echo "⚠️  Failed to download model. You can download it manually later."
        echo "   Download from: $MODEL_URL"
        echo "   Save to: $APP_DIR/models/phi-2.Q4_K_M.gguf"
    }
else
    echo "✅ Model already exists"
fi

# Create environment file
echo "⚙️  Creating environment configuration..."
cat > .env << EOF
MODEL_PATH=$APP_DIR/models/phi-2.Q4_K_M.gguf
UPLOAD_DIR=$APP_DIR/uploads
CHROMA_DB_PATH=$APP_DIR/chroma_db
LOG_LEVEL=INFO
HOST=0.0.0.0
PORT=8000
EOF

# Create systemd service
echo "🔧 Creating systemd service..."
sudo tee /etc/systemd/system/ai-chatbot.service > /dev/null << EOF
[Unit]
Description=Self-Hosted AI Chatbot
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
Environment=PATH=$APP_DIR/venv/bin
ExecStart=$APP_DIR/venv/bin/python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

# Create nginx configuration
echo "🌐 Configuring Nginx..."
sudo tee /etc/nginx/sites-available/ai-chatbot > /dev/null << EOF
server {
    listen 80;
    server_name localhost;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    location /static/ {
        alias $APP_DIR/static/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

# Enable nginx site
sudo ln -sf /etc/nginx/sites-available/ai-chatbot /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx

# Create startup script
cat > start.sh << 'EOF'
#!/bin/bash
cd /opt/ai-chatbot
source venv/bin/activate
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
EOF
chmod +x start.sh

# Create stop script
cat > stop.sh << 'EOF'
#!/bin/bash
sudo systemctl stop ai-chatbot
EOF
chmod +x stop.sh

# Create update script
cat > update.sh << 'EOF'
#!/bin/bash
cd /opt/ai-chatbot
git pull
source venv/bin/activate
pip install -r backend/requirements.txt
sudo systemctl restart ai-chatbot
EOF
chmod +x update.sh

# Set permissions
sudo chown -R $USER:$USER $APP_DIR
chmod -R 755 $APP_DIR

# Enable and start services
echo "🚀 Starting services..."
sudo systemctl daemon-reload
sudo systemctl enable ai-chatbot
sudo systemctl start ai-chatbot
sudo systemctl enable nginx

# Create desktop shortcut (optional)
if [ -d "$HOME/Desktop" ]; then
    cat > "$HOME/Desktop/AI Chatbot.desktop" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=AI Chatbot
Comment=Self-Hosted AI Chatbot
Exec=xdg-open http://localhost
Icon=applications-internet
Terminal=false
Categories=Network;
EOF
    chmod +x "$HOME/Desktop/AI Chatbot.desktop"
fi

# Final status check
echo "🔍 Checking service status..."
sleep 5

if sudo systemctl is-active --quiet ai-chatbot; then
    echo "✅ AI Chatbot service is running"
else
    echo "❌ AI Chatbot service failed to start"
    echo "Check logs with: sudo journalctl -u ai-chatbot -f"
fi

if sudo systemctl is-active --quiet nginx; then
    echo "✅ Nginx is running"
else
    echo "❌ Nginx failed to start"
    echo "Check logs with: sudo journalctl -u nginx -f"
fi

# Display completion message
echo ""
echo "🎉 Installation completed!"
echo ""
echo "📋 Summary:"
echo "   • Application directory: $APP_DIR"
echo "   • Service name: ai-chatbot"
echo "   • Web interface: http://localhost"
echo "   • Model location: $APP_DIR/models/"
echo ""
echo "🔧 Management commands:"
echo "   • Start:   sudo systemctl start ai-chatbot"
echo "   • Stop:    sudo systemctl stop ai-chatbot"
echo "   • Restart: sudo systemctl restart ai-chatbot"
echo "   • Status:  sudo systemctl status ai-chatbot"
echo "   • Logs:    sudo journalctl -u ai-chatbot -f"
echo ""
echo "📁 Important directories:"
echo "   • Uploads: $APP_DIR/uploads"
echo "   • Database: $APP_DIR/chroma_db"
echo "   • Models: $APP_DIR/models"
echo ""
echo "🌐 Access your chatbot at: http://localhost"
echo ""

# Check if model was downloaded
if [ ! -f "$APP_DIR/models/phi-2.Q4_K_M.gguf" ]; then
    echo "⚠️  Note: AI model was not downloaded automatically."
    echo "   You can download it manually:"
    echo "   wget -O $APP_DIR/models/phi-2.Q4_K_M.gguf https://huggingface.co/microsoft/phi-2-gguf/resolve/main/phi-2.Q4_K_M.gguf"
    echo "   Then restart the service: sudo systemctl restart ai-chatbot"
fi

echo ""
echo "🚀 Installation complete! Your AI chatbot is ready to use."
EOF
