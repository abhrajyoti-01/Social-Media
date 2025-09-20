import dotenv from 'dotenv';
import { createServer } from 'http';
import app from './app';
import { initializeDB } from './database';
import { logger } from './utils/logger';
import { setupSocket } from './socket';

// Load environment variables
dotenv.config();

const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

/**
 * Start the server
 */
async function startServer(): Promise<void> {
  try {
    logger.info(`Starting server in ${NODE_ENV} mode...`);

    // Initialize database
    await initializeDB();

    // Create HTTP server
    const server = createServer(app);

    // Setup Socket.io
    const io = setupSocket(app);
    
    // Make io available globally (optional, for use in other parts of the app)
    (global as any).io = io;

    // Start the server
    server.listen(PORT, () => {
      logger.info(`Server is running on port ${PORT}`);
      logger.info(`Environment: ${NODE_ENV}`);
      logger.info(`Health check: http://localhost:${PORT}/health`);
      logger.info(`API base URL: http://localhost:${PORT}/api`);
      logger.info(`Socket.io enabled on port ${PORT}`);
    });

    // Graceful shutdown handling
    const gracefulShutdown = (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);
      
      // Close Socket.io server
      io.close(() => {
        logger.info('Socket.io server closed');
        
        server.close(() => {
          logger.info('HTTP server closed');
          
          // Close database connection
          import('./database/connection').then(({ closeConnection }) => {
            closeConnection().then(() => {
              logger.info('Database connection closed');
              process.exit(0);
            }).catch((error) => {
              logger.error('Error closing database connection:', error);
              process.exit(1);
            });
          }).catch((error) => {
            logger.error('Error importing database connection:', error);
            process.exit(1);
          });
        });
      });

      // Force close after 10 seconds
      setTimeout(() => {
        logger.error('Forcefully shutting down after timeout');
        process.exit(1);
      }, 10000);
    };

    // Handle process termination
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server if this file is run directly
if (require.main === module) {
  startServer();
}

export default startServer;